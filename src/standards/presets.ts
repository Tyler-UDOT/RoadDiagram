import { spawnExtensionFromPort } from '../engine/corridorBuilder';
import { makeSideSpec } from '../engine/crossSection';
import { createConnection, reconcileConnections } from '../engine/snapAndConnect';
import type {
  BlockType,
  EntranceRampType,
  ExitRampType,
  IntersectionLegConfig,
  ProjectState,
  RoadBlock,
  RoadsideAsset,
  RoadsideAssetKind,
  SheetSettings,
  WorkZoneKind,
  WorkZoneOverlay,
} from '../types/road';

let idCounter = 1;
export function nextId(prefix = 'blk'): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36).slice(-4)}-${idCounter}`;
}

export function defaultSheetSettings(overrides: Partial<SheetSettings> = {}): SheetSettings {
  return {
    title: 'UDOT Urban Multimodal Corridor',
    subtitle: 'Roundabout → Business Driveways, Green Bike, Red Bus & TRAX LRT → 4-Way Intersection',
    widthIn: 72, // 6 ft default!
    heightIn: 24, // 2 ft default!
    displayUnit: 'ft',
    printedLaneWidthIn: 2.5, // 2.5 in per 12 ft lane default!
    scaleMode: 'tabletop',
    uiMode: 'simple',
    visualStyle: 'textured',
    standardsProfile: 'udot',
    defaultDwsColor: 'yellow',
    showScaleBar: true,
    showStationTicks: true,
    stationIntervalFt: 50,
    showTitleBlock: true,
    showWorkZones: true,
    showTransitionBadges: true,
    showBreakIndicators: true,
    showRealDistanceCallouts: true,
    showRoadsideAssets: true,
    showSolutionOverlay: false,
    showDimensions: true,
    ...overrides,
  };
}

function makeLeg(overrides: Partial<IntersectionLegConfig> = {}): IntersectionLegConfig {
  return {
    enabled: true,
    lanesIn: 2,
    lanesOut: 2,
    leftTurnLanes: 1,
    rightTurnLanes: 0,
    busLane: false,
    busRedPaint: true,
    bikeLane: false,
    bikeGreenPaint: true,
    bikeTreatment: 'keyhole_pocket',
    twoStageBikeBox: false,
    medianType: 'double_yellow',
    medianWidth: 0,
    crosswalkStyle: 'continental',
    hasCrosswalk: true,
    sidewalkWidth: 6,
    multipurposeTrail: false,
    curbRadiusFt: 16,
    lightRail: false,
    ...overrides,
  };
}

export function createDefaultBlock(
  type: BlockType,
  x = 172,
  y = 57.6,
  opts?: { exitRampDesign?: ExitRampType; entranceRampDesign?: EntranceRampType; rampSide?: 'bottom' | 'top' | 'both' },
): RoadBlock {
  const id = nextId(type.slice(0, 3));

  switch (type) {
    case 'urban_street':
      return {
        id,
        type,
        label: 'Urban Arterial',
        x,
        y,
        rotation: 0,
        length: 84,
        profile: {
          roadClass: 'urban',
          speedLimit: 35,
          laneWidth: 12,
          medianType: 'twltl',
          medianWidth: 12,
          lightRail: false,
          lightRailDynamicEnvelope: true,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, busLane: false, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, busLane: false, curbAndGutter: true, sidewalkWidth: 6 }),
        },
        driveways: [
          { id: nextId('dw'), side: 'bottom', offsetRatio: 0.5, widthFt: 24, flareFt: 6, rightInRightOut: false },
        ],
      };

    case 'intersection_4way':
      return {
        id,
        type,
        label: '4-Way Intersection',
        x,
        y,
        rotation: 0,
        length: 112,
        rampType: 'perpendicular_dual',
        dwsColor: 'yellow',
        showTrafficSignals: true,
        profile: {
          roadClass: 'urban',
          speedLimit: 35,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: true,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
        },
        legs: {
          west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, bikeLane: true, bikeTreatment: 'keyhole_pocket', twoStageBikeBox: true }),
          east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'mixing_zone' }),
          north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'keyhole_pocket' }),
          south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'keyhole_pocket' }),
        },
      };

    case 'intersection_t':
      return {
        id,
        type,
        label: 'T-Intersection',
        x,
        y,
        rotation: 0,
        length: 112,
        rampType: 'perpendicular_dual',
        dwsColor: 'yellow',
        tBranchSide: 'south',
        showTrafficSignals: true,
        profile: {
          roadClass: 'urban',
          speedLimit: 30,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: true,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
        },
        legs: {
          west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 1, bikeLane: true, bikeTreatment: 'mixing_zone', sidewalkWidth: 6 }),
          east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'keyhole_pocket', sidewalkWidth: 6 }),
          north: makeLeg({ enabled: false, lanesIn: 0, lanesOut: 0 }),
          south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'keyhole_pocket', sidewalkWidth: 6 }),
        },
      };

    case 'roundabout':
      return {
        id,
        type,
        label: 'Modern Roundabout',
        x,
        y,
        rotation: 0,
        length: 108,
        roundaboutLanes: 1,
        roundaboutDiameterFt: 58,
        roundaboutLegs: 4,
        truckApronWidthFt: 6.5,
        roundaboutBypassLane: false,
        rampType: 'perpendicular_dual',
        dwsColor: 'yellow',
        profile: {
          roadClass: 'urban',
          speedLimit: 25,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 1, curbAndGutter: true, sidewalkWidth: 6 }),
        },
      };

    case 'rural_highway':
      return {
        id,
        type,
        label: 'Rural Highway (2-Lane)',
        x,
        y,
        rotation: 0,
        length: 84,
        profile: {
          roadClass: 'rural',
          speedLimit: 55,
          laneWidth: 12,
          medianType: 'passing_both',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 1, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'rural_passing_lane':
      return {
        id,
        type,
        label: 'Passing / Climbing Lane',
        x,
        y,
        rotation: 0,
        length: 96,
        passingDirection: 'eb',
        profile: {
          roadClass: 'rural',
          speedLimit: 60,
          laneWidth: 12,
          medianType: 'passing_eb',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 2, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'interstate':
      return {
        id,
        type,
        label: 'I-15 Freeway + Express Lane',
        x,
        y,
        rotation: 0,
        length: 88,
        profile: {
          roadClass: 'freeway',
          speedLimit: 70,
          laneWidth: 12,
          medianType: 'jersey_barrier',
          medianWidth: 4,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 2, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'exit_ramp':
      return {
        id,
        type,
        label: 'Interstate Exit Ramp',
        x,
        y,
        rotation: 0,
        length: 96,
        exitRampDesign: opts?.exitRampDesign ?? 'parallel_decel_1lane',
        rampSide: opts?.rampSide ?? (opts?.exitRampDesign === 'left_exit' ? 'top' : 'bottom'),
        expressDottedAccess: true,
        goreChevrons: true,
        profile: {
          roadClass: 'freeway',
          speedLimit: 70,
          laneWidth: 12,
          medianType: 'jersey_barrier',
          medianWidth: 4,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, hovLane: true, hovType: 'express_dotted_access', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 2, hovLane: true, hovType: 'express_dotted_access', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'entrance_ramp':
      return {
        id,
        type,
        label: opts?.entranceRampDesign === 'metered_hov_bypass' ? 'UDOT Metered On-Ramp' : 'Interstate Entrance Ramp',
        x,
        y,
        rotation: 0,
        length: 98,
        entranceRampDesign: opts?.entranceRampDesign ?? 'parallel_accel_1lane',
        rampSide: opts?.rampSide ?? (opts?.entranceRampDesign === 'left_hov_slip' ? 'top' : 'bottom'),
        expressDottedAccess: true,
        goreChevrons: true,
        profile: {
          roadClass: 'freeway',
          speedLimit: 70,
          laneWidth: 12,
          medianType: 'jersey_barrier',
          medianWidth: 4,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, hovLane: true, hovType: 'express_dotted_access', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 2, hovLane: true, hovType: 'express_dotted_access', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'ddi':
      return {
        id,
        type,
        label: 'UDOT Diverging Diamond (DDI)',
        x,
        y,
        rotation: 0,
        length: 124,
        dwsColor: 'yellow',
        profile: {
          roadClass: 'urban',
          speedLimit: 35,
          laneWidth: 12,
          medianType: 'raised',
          medianWidth: 6,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 }),
        },
      };

    case 'curve':
      return {
        id,
        type,
        label: 'Curved Connector (45°)',
        x,
        y,
        rotation: 0,
        length: 76,
        curveAngleDeg: 45,
        curveDirection: 'right',
        curveRadiusFt: 82,
        profile: {
          roadClass: 'urban',
          speedLimit: 35,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
        },
      };

    case 'spui':
      return {
        id,
        type,
        label: 'UDOT SPUI Interchange',
        x,
        y,
        rotation: 0,
        length: 118,
        realLengthFt: 280,
        dwsColor: 'yellow',
        profile: {
          roadClass: 'urban',
          speedLimit: 40,
          laneWidth: 12,
          medianType: 'raised',
          medianWidth: 6,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 }),
        },
      };

    case 'cfi':
      return {
        id,
        type,
        label: 'UDOT Continuous Flow (CFI)',
        x,
        y,
        rotation: 0,
        length: 132,
        realLengthFt: 360,
        dwsColor: 'yellow',
        cfiDisplacedBothSides: true,
        profile: {
          roadClass: 'urban',
          speedLimit: 45,
          laneWidth: 12,
          medianType: 'raised',
          medianWidth: 4,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 }),
        },
      };

    case 'bridge_river':
      return {
        id,
        type,
        label: 'River Crossing Bridge',
        x,
        y,
        rotation: 0,
        length: 102,
        realLengthFt: 240,
        bridgeCrossing: 'river',
        riverWidthFt: 48,
        riverAngleDeg: 14,
        bridgeGuardrailApproach: true,
        profile: {
          roadClass: 'rural',
          speedLimit: 55,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 1, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'runaway_truck_ramp':
      return {
        id,
        type,
        label: 'Runaway Truck Ramp',
        x,
        y,
        rotation: 0,
        length: 108,
        realLengthFt: 650,
        escapeRampSide: 'bottom',
        escapeRampLengthFt: 650,
        escapeGradePercent: 6,
        profile: {
          roadClass: 'rural',
          speedLimit: 55,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 2, shoulderWidth: 6, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'canyon_road':
      return {
        id,
        type,
        label: 'Utah Canyon Roadway',
        x,
        y,
        rotation: 0,
        length: 112,
        realLengthFt: 480,
        canyonAmplitudeFt: 14,
        canyonWaves: 1,
        canyonRockSide: 'top',
        canyonRiverSide: 'bottom',
        canyonBarrierType: 'guardrail',
        profile: {
          roadClass: 'rural',
          speedLimit: 45,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          centerlineRumbleStrips: true,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, shoulderWidth: 4, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
          bottom: makeSideSpec({ lanes: 1, shoulderWidth: 4, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 }),
        },
      };

    case 'median_bus_station':
      return {
        id,
        type,
        label: 'UTA Median BRT Station',
        x,
        y,
        rotation: 0,
        length: 116,
        realLengthFt: 340,
        stationPlatformLengthFt: 46,
        stationHasCanopy: true,
        stationCrossoverMode: 'bus_crossover',
        dwsColor: 'yellow',
        profile: {
          roadClass: 'urban',
          speedLimit: 35,
          laneWidth: 12,
          medianType: 'raised',
          medianWidth: 10,
          lightRail: false,
          lightRailDynamicEnvelope: true,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, busLane: true, busRedPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 1, busLane: true, busRedPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
        },
      };

    case 'trail_crossing':
      return {
        id,
        type,
        label: 'Trail / School Crossing',
        x,
        y,
        rotation: 0,
        length: 68,
        trailCrosswalkStyle: 'utah_school',
        hasRrfbBeacons: true,
        rampType: 'perpendicular_dual',
        dwsColor: 'yellow',
        profile: {
          roadClass: 'urban',
          speedLimit: 30,
          laneWidth: 12,
          medianType: 'double_yellow',
          medianWidth: 0,
          lightRail: false,
          lightRailDynamicEnvelope: false,
          lightRailPlatform: false,
          top: makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
          bottom: makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 }),
        },
      };
  }
}

export function createRoadsideAsset(kind: RoadsideAssetKind, x = 160, y = 40): RoadsideAsset {
  const isSolution = kind.startsWith('ttc_');
  const labels: Record<RoadsideAssetKind, string> = {
    guardrail_run: 'W-Beam Guardrail',
    concrete_barrier_run: 'Concrete Jersey Barrier',
    cable_barrier_run: 'Cable Barrier',
    crash_cushion_sand: 'Sand Barrel Cushion',
    crash_cushion_quadguard: 'QuadGuard Attenuator',
    gore_delineators: 'Gore Delineators',
    storm_inlet: 'Storm Drain Inlet',
    fire_hydrant: 'Fire Hydrant',
    aps_pushbutton: 'APS Ped Pushbutton',
    bus_stop_shelter: 'UTA Bus Stop Shelter',
    rail_crossing_gate: 'UDOT ST-7 RR Gate',
    utility_pole: 'Utility Pole',
    utility_manhole: 'Utility Manhole',
    culvert_headwall: 'Culvert Headwall',
    streetlight_pole: 'Streetlight Pole',
    its_vms_gantry: 'UDOT VMS Gantry',
    its_cctv_pole: 'ITS CCTV Pole',
    signal_cabinet: 'Signal Controller Cabinet',
    hawk_beacon: 'HAWK / RRFB Beacon',
    sign_stop: 'STOP (R1-1)',
    sign_yield: 'YIELD (R1-2)',
    sign_speed_limit: 'SPEED LIMIT 35',
    sign_one_way: 'ONE WAY (R6-1)',
    sign_do_not_enter: 'DO NOT ENTER',
    sign_signal_ahead: 'SIGNAL AHEAD',
    sign_lane_ends: 'LANE ENDS',
    sign_merge: 'MERGE (W4-1)',
    sign_ped_crossing: 'PED CROSSING',
    sign_exit_gantry: 'EXIT 306 — 600 S',
    ttc_cone_line: 'Cone Taper Line',
    ttc_arrow_board: 'Arrow Board',
    ttc_sign_rwa: 'ROAD WORK',
    ttc_sign_lane_closed: 'LANE CLOSED',
    ttc_sign_detour: 'DETOUR',
    ttc_temp_ramp: 'Temp ADA Ramp',
    ttc_barricade_t3: 'Type III Barricade',
    ttc_flagger: 'Flagger Station',
  };
  const linear =
    kind === 'guardrail_run' ||
    kind === 'concrete_barrier_run' ||
    kind === 'cable_barrier_run' ||
    kind === 'gore_delineators' ||
    kind === 'ttc_cone_line';
  return {
    id: nextId('ast'),
    kind,
    label: labels[kind],
    x,
    y,
    rotation: 0,
    lengthFt: linear ? 40 : undefined,
    isSolutionDevice: isSolution,
  };
}

export function createWorkZoneOverlay(kind: WorkZoneKind, x = 160, y = 62): WorkZoneOverlay {
  const labels: Record<WorkZoneKind, string> = {
    excavation: 'EXCAVATION',
    sidewalk_closure: 'SIDEWALK CLOSED',
    manhole: 'MANHOLE',
    rail_work: 'LRT WORK',
    lane_closure: 'LANE CLOSED',
  };
  const sizes: Record<WorkZoneKind, [number, number]> = {
    excavation: [24, 10],
    sidewalk_closure: [28, 6],
    manhole: [8, 8],
    rail_work: [30, 10],
    lane_closure: [34, 11],
  };
  const [widthFt, heightFt] = sizes[kind];
  return {
    id: nextId('wz'),
    kind,
    label: labels[kind],
    x,
    y,
    widthFt,
    heightFt,
    rotation: 0,
  };
}

export function createBlankProject(overrides: Partial<SheetSettings> = {}): ProjectState {
  return {
    version: 1,
    sheet: defaultSheetSettings({
      title: 'Untitled TTC Training Diagram',
      subtitle: 'Drag blocks from the left palette or open the Guided Builder Wizard',
      ...overrides,
    }),
    blocks: [],
    connections: [],
    workZones: [],
    assets: [],
    dimensions: [],
  };
}

export type BuilderCategory = 'interstate' | 'intersection' | 'rural_highway';

export interface PresetMeta {
  id: string;
  category: BuilderCategory;
  name: string;
  city?: string;
  description: string;
  tags: string[];
  build: () => ProjectState;
}

/**
 * Filters presets by intersection name, road name, city, tags, or description.
 */
export function searchPresets(query: string, category?: BuilderCategory): PresetMeta[] {
  const q = query.trim().toLowerCase();
  return PRESETS.filter((p) => {
    if (category && !q && p.category !== category) return false;
    if (!q) return true;
    const hay = `${p.name} ${p.city ?? ''} ${p.description} ${p.tags.join(' ')} ${p.category}`.toLowerCase();
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  });
}

export const PRESETS: PresetMeta[] = [
  // =========================================================================
  // INTERSTATE PRESETS (4)
  // =========================================================================
  {
    id: 'i15-express-ramps',
    category: 'interstate',
    name: 'UDOT I-15 Express Lane & Metered Ramps',
    description: 'I-15 Mainline w/ Double-White Express Lanes → Metered HOV Bypass On-Ramp → Aux Weave → Parallel Decel Exit',
    tags: ['Express Lane', 'Metered HOV', 'Aux Weave', '70 mph'],
    build: () => {
      const ent = createDefaultBlock('entrance_ramp', 82, 35, { entranceRampDesign: 'metered_hov_bypass' });
      ent.length = 98;
      ent.label = 'UDOT Metered On-Ramp + HOV';
      ent.expressDottedAccess = true;
      ent.profile.top = makeSideSpec({
        lanes: 2,
        hovLane: true,
        hovType: 'express_dotted_access',
        shoulderWidth: 8,
        rumbleStrips: true,
        curbAndGutter: false,
        sidewalkWidth: 0,
      });

      const ext = createDefaultBlock('exit_ramp', 250, 35, { exitRampDesign: 'parallel_decel_1lane' });
      ext.length = 98;
      ext.label = 'Parallel Decel Off-Ramp';
      ext.expressDottedAccess = true;
      ext.profile.top = makeSideSpec({
        lanes: 2,
        hovLane: true,
        hovType: 'express_dotted_access',
        shoulderWidth: 8,
        rumbleStrips: true,
        curbAndGutter: false,
        sidewalkWidth: 0,
      });

      const conns = [];
      const c1 = createConnection(ent, 'east', ext, 'west', 'c-weave-1');
      if (c1) conns.push(c1);
      const reconciled = reconcileConnections([ent, ext], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'UDOT I-15 Express Lane & Interchange',
          subtitle: 'Metered On-Ramp w/ HOV Bypass → Aux Weave → Parallel Decel Exit',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: reconciled.blocks,
        connections: reconciled.connections,
        workZones: [
          {
            id: 'wz-fwy-1',
            kind: 'lane_closure',
            label: 'RIGHT LANE CLOSED',
            x: (reconciled.blocks[0].x + reconciled.blocks[1].x) / 2,
            y: 67,
            widthFt: 30,
            heightFt: 10,
            rotation: 0,
          },
        ],
      };
    },
  },
  {
    id: 'i15-dual-interchange',
    category: 'interstate',
    name: 'Dual Freeway Interchange Corridor (2 On / 2 Off)',
    description: 'Two full freeway interchanges w/ dual on/off ramps, Express Lanes & gore crash cushions — auto Fit-to-Page',
    tags: ['2 Interchanges', 'Dual Ramps', 'Crash Cushions', 'Fit-to-Page'],
    build: () => {
      const ex1 = createDefaultBlock('exit_ramp', 60, 75, { exitRampDesign: 'parallel_decel_1lane' });
      ex1.length = 104;
      ex1.rampSide = 'both';
      ex1.label = 'Interchange 1 Off-Ramps';

      const en1 = createDefaultBlock('entrance_ramp', 180, 75, { entranceRampDesign: 'metered_hov_bypass' });
      en1.length = 106;
      en1.rampSide = 'both';
      en1.label = 'Interchange 1 On-Ramps';

      const ex2 = createDefaultBlock('exit_ramp', 340, 75, { exitRampDesign: 'two_lane_optional' });
      ex2.length = 110;
      ex2.rampSide = 'bottom';
      ex2.label = 'Interchange 2 2-Lane Exit';

      const en2 = createDefaultBlock('entrance_ramp', 460, 75, { entranceRampDesign: 'parallel_accel_1lane' });
      en2.length = 106;
      en2.rampSide = 'bottom';
      en2.label = 'Interchange 2 Accel On-Ramp';

      const conns = [];
      const c1 = createConnection(ex1, 'east', en1, 'west', 'c-i1');
      const c2 = createConnection(en1, 'east', ex2, 'west', 'c-weave-mid');
      const c3 = createConnection(ex2, 'east', en2, 'west', 'c-i2');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      if (c3) conns.push(c3);
      const rec = reconcileConnections([ex1, en1, ex2, en2], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'UDOT I-15 Dual-Interchange Corridor (2 On / 2 Off)',
          subtitle: 'Fit-to-Page Auto-Scale · Express Lanes, Metered HOV Bypass & Auxiliary Weave',
          scaleMode: 'fit_to_page',
          visualStyle: 'vector',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [
          createRoadsideAsset('crash_cushion_sand', rec.blocks[0].x + 26, 118),
          createRoadsideAsset('crash_cushion_quadguard', rec.blocks[2].x + 28, 118),
        ],
        dimensions: [
          {
            id: 'dim-wv-1',
            x1: rec.blocks[1].x + 53,
            y1: 112,
            x2: rec.blocks[2].x - 55,
            y2: 112,
            label: "1,000' AUX WEAVE",
            offsetFt: 16,
            color: '#2563EB',
          },
        ],
      };
    },
  },
  {
    id: 'interstate-lane-drop-fork',
    category: 'interstate',
    name: 'Mandatory "EXIT ONLY" Lane-Drop & 2-Lane Major Fork',
    description: '8-lane interstate mainline feeding a MUTCD Fig. 3B-8C mandatory EXIT ONLY lane drop and 2-lane system split',
    tags: ['EXIT ONLY Drop', '2-Lane Fork', 'MUTCD Fig. 3B-10', 'Jersey Barrier'],
    build: () => {
      const ml = createDefaultBlock('interstate', 64, 58);
      ml.length = 88;
      ml.label = 'I-80 / I-15 Mainline (4L + HOV)';
      ml.profile.top = makeSideSpec({ lanes: 3, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });
      ml.profile.bottom = makeSideSpec({ lanes: 3, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 10, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });

      const drop = createDefaultBlock('exit_ramp', 186, 58, { exitRampDesign: 'lane_drop_1lane' });
      drop.length = 104;
      drop.label = 'EXIT ONLY Mandatory Lane Drop';
      drop.profile.top = makeSideSpec({ lanes: 3, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });
      drop.profile.bottom = makeSideSpec({ lanes: 3, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });

      const fork = createDefaultBlock('exit_ramp', 316, 58, { exitRampDesign: 'two_lane_optional' });
      fork.length = 110;
      fork.label = '2-Lane System Split (Optional Lane)';
      fork.profile.top = makeSideSpec({ lanes: 3, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });
      fork.profile.bottom = makeSideSpec({ lanes: 2, hovLane: true, hovType: 'buffer_double_white', shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });

      const conns = [];
      const c1 = createConnection(ml, 'east', drop, 'west', 'c-ml-drp');
      const c2 = createConnection(drop, 'east', fork, 'west', 'c-drp-frk');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([ml, drop, fork], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Interstate Mandatory EXIT ONLY Lane-Drop & System Split',
          subtitle: 'MUTCD Sec. 3B.05 3×9 Dotted Lane-Drop Markings, Neutral Gore Chevrons & Crash Attenuators',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [
          createRoadsideAsset('crash_cushion_quadguard', rec.blocks[1].x + 22, 118),
          createRoadsideAsset('crash_cushion_sand', rec.blocks[2].x + 24, 118),
        ],
        dimensions: [],
      };
    },
  },
  {
    id: 'interstate-cd-loop',
    category: 'interstate',
    name: 'Collector-Distributor (C-D) Split & Cloverleaf Loop Ramps',
    description: 'Barrier-separated 2-lane C-D split feeding a Green Book Fig. 10-50 tight-radius loop exit and loop entrance merge',
    tags: ['C-D Barrier Split', 'Loop Off-Ramp', 'Loop On-Ramp', 'Green Book Ch. 10'],
    build: () => {
      const cd = createDefaultBlock('exit_ramp', 68, 60, { exitRampDesign: 'cd_split' });
      cd.length = 108;
      cd.label = 'Barrier-Separated C-D Split';

      const loopEx = createDefaultBlock('exit_ramp', 194, 60, { exitRampDesign: 'loop_exit' });
      loopEx.length = 108;
      loopEx.label = 'Parclo / Cloverleaf Loop Exit';

      const loopEn = createDefaultBlock('entrance_ramp', 320, 60, { entranceRampDesign: 'loop_entrance' });
      loopEn.length = 108;
      loopEn.label = 'Cloverleaf Loop Entrance';

      const conns = [];
      const c1 = createConnection(cd, 'east', loopEx, 'west', 'c-cd-lx');
      const c2 = createConnection(loopEx, 'east', loopEn, 'west', 'c-lx-ln');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([cd, loopEx, loopEn], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Interstate C-D Split & Cloverleaf Loop Interchange',
          subtitle: 'AASHTO Green Book Sec. 10.9.2 C-D Barrier Split + Loop Off-Ramp & Loop Acceleration Merge',
          scaleMode: 'fit_to_page',
          visualStyle: 'vector',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [createRoadsideAsset('gore_delineators', rec.blocks[0].x + 26, 102)],
        dimensions: [],
      };
    },
  },

  // =========================================================================
  // INTERSECTION PRESETS (6)
  // =========================================================================
  {
    id: 'intersection-4way-multimodal',
    category: 'intersection',
    name: '4-Way Signalized Intersection (Dual Lefts + Bike + Red Bus)',
    description: 'High-capacity 4-way urban intersection with dual left-turn guide arcs, keyhole green bike pockets, red bus lanes & ADA ramps',
    tags: ['Dual Left Arcs', 'Green Bike', 'Red Bus Lane', 'PROWAG Ramps'],
    build: () => {
      const west = createDefaultBlock('urban_street', 58, 58);
      west.length = 78;
      west.label = 'West Multimodal Arterial';
      west.profile.medianType = 'raised';
      west.profile.medianWidth = 6;
      west.profile.top = makeSideSpec({ lanes: 2, busLane: true, busRedPaint: true, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      west.profile.bottom = makeSideSpec({ lanes: 2, busLane: true, busRedPaint: true, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      west.driveways = [];

      const inter = createDefaultBlock('intersection_4way', 180, 58);
      inter.length = 128;
      inter.label = 'Major 4-Way Signalized Intersection';
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 2, rightTurnLanes: 1, busLane: true, busRedPaint: true, bikeLane: true, bikeGreenPaint: true, bikeTreatment: 'keyhole_pocket', twoStageBikeBox: true, medianType: 'raised', medianWidth: 6 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 2, rightTurnLanes: 1, busLane: true, busRedPaint: true, bikeLane: true, bikeGreenPaint: true, bikeTreatment: 'keyhole_pocket', medianType: 'raised', medianWidth: 6 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, bikeLane: true, bikeGreenPaint: true, bikeTreatment: 'mixing_zone' }),
        south: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, bikeLane: true, bikeGreenPaint: true, bikeTreatment: 'mixing_zone' }),
      };

      const east = createDefaultBlock('urban_street', 302, 58);
      east.length = 78;
      east.label = 'East Multimodal Arterial';
      east.profile.medianType = 'raised';
      east.profile.medianWidth = 6;
      east.profile.top = makeSideSpec({ lanes: 2, busLane: true, busRedPaint: true, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      east.profile.bottom = makeSideSpec({ lanes: 2, busLane: true, busRedPaint: true, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      east.driveways = [
        { id: 'dw-m4-1', side: 'bottom', offsetRatio: 0.55, widthFt: 24, flareFt: 6, rightInRightOut: true },
      ];

      const conns = [];
      const c1 = createConnection(west, 'east', inter, 'west', 'c-m4-w');
      const c2 = createConnection(inter, 'east', east, 'west', 'c-m4-e');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([west, inter, east], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: '4-Way Urban Signalized Multimodal Intersection',
          subtitle: 'Dual Left-Turn Dotted Guide Arcs, Keyhole Green Bike Pockets, Continuous Red Bus Lanes & Dual ADA Ramps',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'urban-corridor',
    category: 'intersection',
    name: 'TRAX Light Rail, Roundabout & 4-Way Corridor',
    description: 'Roundabout → Business Driveways, Green Bike, Red Bus & Trail → 4-Way Intersection w/ Center TRAX LRT',
    tags: ['TRAX Light Rail', 'Roundabout', '4-Way Signal', 'Business Driveways'],
    build: () => {
      const rbt = createDefaultBlock('roundabout', 50, 52);
      rbt.length = 88;
      rbt.roundaboutDiameterFt = 50;
      rbt.label = 'West Roundabout';

      const art = createDefaultBlock('urban_street', 162, 52);
      art.length = 70;
      art.label = 'Multimodal Arterial';
      art.profile.medianType = 'light_rail';
      art.profile.medianWidth = 14;
      art.profile.lightRail = true;
      art.profile.lightRailDynamicEnvelope = true;
      art.profile.top = makeSideSpec({
        lanes: 1,
        bikeLane: true,
        bikeGreenPaint: true,
        curbAndGutter: true,
        sidewalkWidth: 6,
        multipurposeTrail: true,
        trailWidth: 7,
      });
      art.profile.bottom = makeSideSpec({
        lanes: 1,
        busLane: true,
        busRedPaint: true,
        bikeLane: true,
        bikeGreenPaint: true,
        curbAndGutter: true,
        sidewalkWidth: 6,
      });
      art.driveways = [
        { id: 'dw-1', side: 'bottom', offsetRatio: 0.36, widthFt: 20, flareFt: 5, rightInRightOut: false },
        { id: 'dw-2', side: 'top', offsetRatio: 0.68, widthFt: 22, flareFt: 5, rightInRightOut: true },
      ];

      const inter = createDefaultBlock('intersection_4way', 274, 52);
      inter.length = 104;
      inter.label = 'East Signalized LRT Intersection';
      inter.profile.lightRail = true;
      inter.legs = {
        west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 1, busLane: true, busRedPaint: true, bikeLane: true, bikeTreatment: 'keyhole_pocket', twoStageBikeBox: true, lightRail: true }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'mixing_zone', lightRail: true }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'keyhole_pocket', sidewalkWidth: 5 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, bikeLane: true, bikeTreatment: 'keyhole_pocket', sidewalkWidth: 5 }),
      };

      const conns = [];
      const c1 = createConnection(rbt, 'east', art, 'west', 'c-rbt-art');
      const c2 = createConnection(art, 'east', inter, 'west', 'c-art-int');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const reconciled = reconcileConnections([rbt, art, inter], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'UDOT Urban Multimodal Corridor',
          subtitle: 'Roundabout → Business Driveways, Green Bike, Red Bus & TRAX LRT → 4-Way Intersection',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: reconciled.blocks,
        connections: reconciled.connections,
        workZones: [
          {
            id: 'wz-demo-1',
            kind: 'sidewalk_closure',
            label: 'TPAR DETOUR',
            x: reconciled.blocks[1].x,
            y: 93.5,
            widthFt: 24,
            heightFt: 5.0,
            rotation: 0,
          },
        ],
      };
    },
  },
  {
    id: 'nacto-t-intersection',
    category: 'intersection',
    name: 'UDOT / NACTO Multimodal T-Intersection',
    description: 'Clean vector T-intersection matching reference photo: dashed green bike mixing zone, red bus & dual ADA ramps',
    tags: ['3-Leg T', 'Bike Mixing Zone', 'Red Bus', 'CAD Vector'],
    build: () => {
      const west = createDefaultBlock('urban_street', 50, 50);
      west.length = 74;
      west.label = 'West Approach';
      west.profile.medianType = 'double_yellow';
      west.profile.medianWidth = 0;
      west.profile.top = makeSideSpec({ lanes: 1, bikeLane: false, curbAndGutter: true, sidewalkWidth: 6 });
      west.profile.bottom = makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, busLane: false, curbAndGutter: true, sidewalkWidth: 6 });
      west.driveways = [];

      const tint = createDefaultBlock('intersection_t', 158, 50);
      tint.length = 112;
      tint.tBranchSide = 'south';
      tint.label = 'Bike Mixing T-Intersection';
      tint.legs = {
        west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 1, bikeLane: true, bikeGreenPaint: true, bikeTreatment: 'mixing_zone', sidewalkWidth: 6 }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, busLane: true, busRedPaint: true, bikeLane: true, bikeGreenPaint: true, bikeTreatment: 'keyhole_pocket', sidewalkWidth: 6 }),
        north: makeLeg({ enabled: false, lanesIn: 0, lanesOut: 0 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeGreenPaint: true, bikeTreatment: 'keyhole_pocket', busLane: false, sidewalkWidth: 6 }),
      };

      const east = createDefaultBlock('urban_street', 274, 50);
      east.length = 74;
      east.label = 'East Arterial';
      east.profile.medianType = 'double_yellow';
      east.profile.medianWidth = 0;
      east.profile.top = makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, busLane: true, busRedPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      east.profile.bottom = makeSideSpec({ lanes: 1, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      east.driveways = [
        { id: 'dw-e1', side: 'bottom', offsetRatio: 0.55, widthFt: 22, flareFt: 5, rightInRightOut: false },
      ];

      const conns = [];
      const c1 = createConnection(west, 'east', tint, 'west', 'c-wt');
      const c2 = createConnection(tint, 'east', east, 'west', 'c-te');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const reconciled = reconcileConnections([west, tint, east], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'UDOT/NACTO Multimodal T-Intersection',
          subtitle: 'Green Bike Mixing Zone, Continental Crosswalks, Dual Ramps & DWS',
          visualStyle: 'vector',
        }),
        blocks: reconciled.blocks,
        connections: reconciled.connections,
        workZones: [],
        assets: [
          createRoadsideAsset('storm_inlet', 110, 62),
          createRoadsideAsset('aps_pushbutton', 120, 66),
        ],
        dimensions: [
          {
            id: 'dim-mix-1',
            x1: 96,
            y1: 58,
            x2: 126,
            y2: 58,
            label: "60.0' MIXING ZONE",
            offsetFt: -22,
            color: '#D81B60',
          },
        ],
      };
    },
  },
  {
    id: 'roundabout-multilane',
    category: 'intersection',
    name: 'Modern 2-Lane Roundabout & Trail Crossing',
    description: 'FHWA MUTCD Ch. 3C 2-lane roundabout w/ truck apron, dotted entry lines & splitter DWS connected to an RRFB trail crossing',
    tags: ['2-Lane Roundabout', 'MUTCD Ch. 3C', 'Truck Apron', 'RRFB Trail Crossing'],
    build: () => {
      const appW = createDefaultBlock('urban_street', 54, 58);
      appW.length = 72;
      appW.label = 'West Divided Parkway';
      appW.profile.medianType = 'raised';
      appW.profile.medianWidth = 6;
      appW.profile.top = makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      appW.profile.bottom = makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      appW.driveways = [];

      const rbt = createDefaultBlock('roundabout', 176, 58);
      rbt.length = 128;
      rbt.roundaboutLanes = 2;
      rbt.roundaboutDiameterFt = 78;
      rbt.roundaboutBypassLane = true;
      rbt.label = '2-Lane Modern Roundabout';
      rbt.profile.top = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 });
      rbt.profile.bottom = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 });

      const trl = createDefaultBlock('trail_crossing', 298, 58);
      trl.length = 74;
      trl.label = 'Mid-Block RRFB Trail Crossing';
      trl.profile.top = makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      trl.profile.bottom = makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });

      const conns = [];
      const c1 = createConnection(appW, 'east', rbt, 'west', 'c-rbt2-w');
      const c2 = createConnection(rbt, 'east', trl, 'west', 'c-rbt2-e');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([appW, rbt, trl], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Modern 2-Lane Roundabout & Multi-Use Trail Crossing',
          subtitle: 'MUTCD Fig. 3C-1 Dotted Entry Lines, Shark-Teeth Yield, Truck Apron & RRFB School/Trail Crossing',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'udot-spui-brt',
    category: 'intersection',
    name: 'UDOT SPUI, Flex Lanes & Median BRT Station',
    description: 'Single-Point Urban Interchange → UDOT Flex Lanes → UTA Median Bus Station w/ Right-Side Door Crossover',
    tags: ['UDOT SPUI', 'Flex Lanes', 'Median BRT Crossover'],
    build: () => {
      const spui = createDefaultBlock('spui', 64, 52);
      spui.length = 104;
      spui.label = 'UDOT SPUI';

      const flex = createDefaultBlock('urban_street', 170, 52);
      flex.length = 74;
      flex.label = 'UDOT Flex Lane + Bus Stop';
      flex.profile.medianType = 'flex_lane';
      flex.profile.flexLaneCount = 1;
      flex.profile.flexDirection = 'eb';
      flex.profile.top = makeSideSpec({ lanes: 1, curbAndGutter: true, sidewalkWidth: 6 });
      flex.profile.bottom = makeSideSpec({ lanes: 1, curbAndGutter: true, sidewalkWidth: 6 });
      flex.driveways = [];
      flex.busStops = [
        { id: 'bs-1', side: 'bottom', offsetRatio: 0.5, pulloutBay: true, hasShelter: true, lengthFt: 32 },
      ];

      const brt = createDefaultBlock('median_bus_station', 284, 52);
      brt.length = 108;
      brt.stationCrossoverMode = 'bus_crossover';
      brt.label = 'UTA UVX Median BRT Station';

      const conns = [];
      const c1 = createConnection(spui, 'east', flex, 'west', 'c-sf');
      const c2 = createConnection(flex, 'east', brt, 'west', 'c-fb');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([spui, flex, brt], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'UDOT SPUI, Flex Lanes & UTA Median BRT Station',
          subtitle: 'Single-Point Interchange → Flex Lane + Bus Bay → Right-Side Door Median Bus Crossover',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'udot-cfi-corridor',
    category: 'intersection',
    name: 'UDOT Continuous Flow Intersection (CFI)',
    description: 'Bangerter-style Displaced Left-Turn CFI with cable median approach & traditional right-side bus stops',
    tags: ['Displaced Left CFI', 'Cable Median', 'Curbside Bus Stop'],
    build: () => {
      const appW = createDefaultBlock('urban_street', 58, 52);
      appW.length = 80;
      appW.label = 'West Arterial + Bus Stop';
      appW.profile.medianType = 'cable_barrier';
      appW.profile.medianWidth = 6;
      appW.profile.top = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 });
      appW.profile.bottom = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6 });
      appW.driveways = [];
      appW.busStops = [
        { id: 'bs-cfi-1', side: 'bottom', offsetRatio: 0.45, pulloutBay: false, hasShelter: true, lengthFt: 30 },
      ];

      const cfi = createDefaultBlock('cfi', 180, 52);
      cfi.length = 128;
      cfi.label = 'Bangerter Style CFI';

      const appE = createDefaultBlock('urban_street', 300, 52);
      appE.length = 74;
      appE.label = 'East Arterial';
      appE.profile.medianType = 'raised';
      appE.profile.medianWidth = 6;
      appE.profile.top = makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      appE.profile.bottom = makeSideSpec({ lanes: 2, bikeLane: true, bikeGreenPaint: true, curbAndGutter: true, sidewalkWidth: 6 });
      appE.driveways = [];

      const conns = [];
      const c1 = createConnection(appW, 'east', cfi, 'west', 'c-wc');
      const c2 = createConnection(cfi, 'east', appE, 'west', 'c-ce');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([appW, cfi, appE], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'UDOT Continuous Flow Intersection (CFI) Corridor',
          subtitle: 'Cable Median & Curbside Bus Stop → Displaced Left-Turn CFI → Green Bike Arterial',
          scaleMode: 'fit_to_page',
          visualStyle: 'vector',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [
          createRoadsideAsset('fire_hydrant', rec.blocks[0].x + 24, 92),
          createRoadsideAsset('storm_inlet', rec.blocks[2].x - 16, 86),
        ],
        dimensions: [],
      };
    },
  },

  // =========================================================================
  // REAL UTAH INTERSECTION PRESETS (17 — Modeled from Aerial Field Studies)
  // =========================================================================
  {
    id: 'bangerter-3500s-cfi',
    category: 'intersection',
    name: 'Bangerter Hwy & 3500 S (CFI)',
    city: 'West Valley City',
    description: 'Skewed Displaced Left-Turn CFI on Bangerter Hwy (SR-154) & 3500 S in West Valley City with channelized right-turn slip lanes',
    tags: ['West Valley City', 'CFI / DLT', 'Skewed', 'Slip Lanes'],
    build: () => {
      const appW = createDefaultBlock('urban_street', 48, 60);
      appW.length = 68;
      appW.label = 'Bangerter Hwy (SR-154) South';
      appW.driveways = [];
      appW.profile.speedLimit = 50;
      appW.profile.medianType = 'raised';
      appW.profile.medianWidth = 6;
      appW.profile.top = makeSideSpec({ lanes: 3, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });
      appW.profile.bottom = makeSideSpec({ lanes: 3, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });

      const cfi = createDefaultBlock('cfi', 184, 60);
      cfi.length = 176;
      cfi.label = 'Bangerter Hwy & 3500 S (CFI)';
      cfi.skewAngleDeg = 102;
      cfi.cfiRightTurnSlip = true;
      cfi.profile.speedLimit = 50;

      const appE = createDefaultBlock('urban_street', 320, 60);
      appE.length = 68;
      appE.label = 'Bangerter Hwy (SR-154) North';
      appE.driveways = [];
      appE.profile.speedLimit = 50;
      appE.profile.medianType = 'raised';
      appE.profile.medianWidth = 6;
      appE.profile.top = makeSideSpec({ lanes: 3, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });
      appE.profile.bottom = makeSideSpec({ lanes: 3, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });

      const conns = [];
      const c1 = createConnection(appW, 'east', cfi, 'west', 'c-b35-w');
      const c2 = createConnection(cfi, 'east', appE, 'west', 'c-b35-e');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([appW, cfi, appE], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Bangerter Hwy (SR-154) & 3500 S — West Valley City, UT',
          subtitle: 'Skewed Displaced Left-Turn (CFI) · Raised Channelizing Islands · Channelized Right-Turn Slip Lanes',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'i15-n-hill-field-spui',
    category: 'interstate',
    name: 'I-15 & N Hill Field Rd (SPUI)',
    city: 'Layton',
    description: 'Single-Point Urban Interchange at I-15 & N Hill Field Rd in Layton with 4 landscaped pork-chop right-turn channelizing islands',
    tags: ['Layton', 'I-15 SPUI', 'Pork-Chop Islands'],
    build: () => {
      const appW = createDefaultBlock('urban_street', 50, 60);
      appW.length = 72;
      appW.label = 'N Hill Field Rd (West)';
      appW.driveways = [];
      appW.profile.speedLimit = 40;
      appW.profile.medianType = 'raised';
      appW.profile.medianWidth = 6;
      appW.profile.top = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 5 });
      appW.profile.bottom = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 5 });

      const spui = createDefaultBlock('spui', 180, 60);
      spui.length = 148;
      spui.label = 'I-15 & N Hill Field Rd (SPUI)';
      spui.profile.speedLimit = 40;

      const appE = createDefaultBlock('urban_street', 310, 60);
      appE.length = 72;
      appE.label = 'N Hill Field Rd (East)';
      appE.driveways = [];
      appE.profile.speedLimit = 40;
      appE.profile.medianType = 'raised';
      appE.profile.medianWidth = 6;
      appE.profile.top = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 5 });
      appE.profile.bottom = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 5 });

      const conns = [];
      const c1 = createConnection(appW, 'east', spui, 'west', 'c-hf-w');
      const c2 = createConnection(spui, 'east', appE, 'west', 'c-hf-e');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([appW, spui, appE], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'I-15 & N Hill Field Rd (SPUI) — Layton, UT',
          subtitle: 'UDOT SPUI · Sweeping Opposing Left-Turn Guides · 4 Triangular Pork-Chop Right-Turn Islands',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'main-st-hill-field-rd',
    category: 'intersection',
    name: 'Main St & Hill Field Rd',
    city: 'Layton',
    description: 'High-volume 4-way urban arterial intersection in Layton with dual/single left-turn bays, right-turn pockets, parallel crosswalks & grass park strips',
    tags: ['Layton', '4-Way Arterial', 'Parallel X-Walk', 'Park Strip'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 148;
      inter.label = 'Main St & Hill Field Rd';
      inter.profile.speedLimit = 40;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 6, parkStripWidth: 6 }),
        south: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 6, parkStripWidth: 6 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'W Hill Field Rd';
      extW.block.length = 72;
      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'N Hill Field Rd';
      extE.block.length = 72;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Main St & Hill Field Rd — Layton, UT',
          subtitle: 'Dual/Single Left-Turn Bays · Right-Turn Pockets · Parallel Crosswalks · 6\' Grass Utility Park Strips',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'harrison-blvd-3850s-dixon-pkwy',
    category: 'intersection',
    name: 'Harrison Blvd & E 3850 S / Dixon Pkwy',
    city: 'Ogden',
    description: 'Weber State University compound junction in Ogden: Harrison Blvd T-intersection with bike lanes linked via E 3850 S into the 4-leg Dixon Pkwy roundabout',
    tags: ['Ogden', 'T-Int + Roundabout', 'Bike Lanes', 'WSU'],
    build: () => {
      const tInt = createDefaultBlock('intersection_t', 100, 62);
      tInt.length = 128;
      tInt.rotation = 90;
      tInt.tBranchSide = 'north';
      tInt.label = 'Harrison Blvd & E 3850 S';
      tInt.profile.speedLimit = 40;
      tInt.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, bikeLane: true, bikeGreenPaint: false, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 6, parkStripWidth: 6 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, bikeLane: true, bikeGreenPaint: false, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 6, parkStripWidth: 6 }),
        north: makeLeg({ enabled: true, lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 1, bikeLane: false, crosswalkStyle: 'parallel', sidewalkWidth: 6, parkStripWidth: 5 }),
        south: makeLeg({ enabled: false, lanesIn: 0, lanesOut: 0, hasCrosswalk: false }),
      };

      const link = spawnExtensionFromPort(tInt, 'north', 'continue_street')!;
      link.block.label = 'E 3850 S Connector';
      link.block.length = 52;

      const rbt = createDefaultBlock('roundabout', link.block.x + 80, link.block.y);
      rbt.label = 'Dixon Pkwy & E 3850 S Roundabout';
      rbt.roundaboutLanes = 1;
      rbt.roundaboutLegs = 4;
      rbt.roundaboutDiameterFt = 64;
      rbt.roundaboutBypassLane = true;

      const conns = [link.connection];
      const cRbt = createConnection(link.block, 'east', rbt, 'west', 'c-wsu-rbt');
      if (cRbt) conns.push(cRbt);

      const rec = reconcileConnections([tInt, link.block, rbt], conns, tInt.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Harrison Blvd & E 3850 S / Dixon Pkwy — Ogden, UT',
          subtitle: 'Harrison Blvd Bike-Lane T-Intersection → E 3850 S Connector → 4-Leg Dixon Pkwy Roundabout',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'harrison-blvd-sr203-1550e',
    category: 'intersection',
    name: 'Harrison Blvd (SR-203) & S 1550 E',
    city: 'South Ogden',
    description: 'Channelized Y-split arterial intersection in South Ogden featuring a large landscaped triangular split island and right-turn slip lane',
    tags: ['South Ogden', 'SR-203 Split', 'Large Split Island', 'Slip Lane'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 176;
      inter.skewAngleDeg = 110;
      inter.label = 'Harrison Blvd (SR-203) & S 1550 E';
      inter.profile.speedLimit = 45;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, rightTurnSlipLane: true, slipLaneStyle: 'pork_chop', crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 4, sidewalkWidth: 6, parkStripWidth: 5 }),
        south: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, rightTurnSlipLane: true, slipLaneStyle: 'large_split', crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 4, sidewalkWidth: 6, parkStripWidth: 5 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'Harrison Blvd / US-89 NW';
      extW.block.length = 64;
      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'S 1550 E / US-89 SE';
      extE.block.length = 64;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Harrison Blvd (SR-203) & S 1550 E — South Ogden, UT',
          subtitle: 'Skewed 110° Junction · Large Landscaped Split Island (SR-203) · Channelized Right-Turn Slip Lane',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'us89-skyline-dr',
    category: 'intersection',
    name: 'US-89 & Skyline Dr',
    city: 'South Ogden',
    description: 'Skewed major 4-way arterial intersection in South Ogden with dual left-turn bays, raised concrete medians & pork-chop right-turn slip lane',
    tags: ['South Ogden', 'US-89', 'Dual Lefts', 'Pork-Chop Slip'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 168;
      inter.skewAngleDeg = 105;
      inter.label = 'US-89 & Skyline Dr';
      inter.profile.speedLimit = 50;
      inter.legs = {
        west: makeLeg({ lanesIn: 3, lanesOut: 3, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 8, sidewalkWidth: 6, parkStripWidth: 6 }),
        east: makeLeg({ lanesIn: 3, lanesOut: 3, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 8, sidewalkWidth: 6, parkStripWidth: 6 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, rightTurnSlipLane: true, slipLaneStyle: 'pork_chop', crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
        south: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'US-89 Northbound / West';
      extW.block.length = 64;
      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'US-89 Southbound / East';
      extE.block.length = 64;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'US-89 & Skyline Dr — South Ogden, UT',
          subtitle: '6-Lane US-89 · Dual Left-Turn Bays · Pork-Chop Channelized Right-Turn Slip Lane · Raised Medians',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'harrison-blvd-36th-st-ogx',
    category: 'intersection',
    name: 'Harrison Blvd & 36th St (OGX BRT)',
    city: 'Ogden',
    description: 'UTA OGX Bus Rapid Transit red median crossover station on Harrison Blvd in Ogden feeding directly into the 36th St 4-way signalized intersection',
    tags: ['Ogden', 'UTA OGX BRT', 'Crossover Station', 'Red Bus'],
    build: () => {
      const brt = createDefaultBlock('median_bus_station', 74, 62);
      brt.length = 112;
      brt.label = 'Harrison Blvd OGX BRT Station';
      brt.stationCrossoverMode = 'bus_crossover';
      brt.profile.speedLimit = 40;
      brt.profile.top = makeSideSpec({ lanes: 2, busLane: true, busRedPaint: true, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 5 });
      brt.profile.bottom = makeSideSpec({ lanes: 2, busLane: true, busRedPaint: true, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 5 });

      const inter = createDefaultBlock('intersection_4way', 206, 62);
      inter.length = 136;
      inter.label = 'Harrison Blvd & 36th St';
      inter.profile.speedLimit = 40;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, busLane: true, busRedPaint: true, crosswalkStyle: 'parallel', medianType: 'double_yellow', sidewalkWidth: 6, parkStripWidth: 5 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, busLane: true, busRedPaint: true, crosswalkStyle: 'parallel', medianType: 'double_yellow', sidewalkWidth: 6, parkStripWidth: 5 }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', sidewalkWidth: 6, parkStripWidth: 5 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', sidewalkWidth: 6, parkStripWidth: 5 }),
      };

      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'Harrison Blvd (North of 36th St)';
      extE.block.length = 64;

      const conns = [];
      const c1 = createConnection(brt, 'east', inter, 'west', 'c-ogx-1');
      if (c1) conns.push(c1);
      conns.push(extE.connection);

      const rec = reconcileConnections([brt, inter, extE.block], conns, inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Harrison Blvd & 36th St (OGX BRT) — Ogden, UT',
          subtitle: 'Red Center-Running OGX Busway · Right-Side-Door Crossover Platform · 36th St 4-Way Intersection',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  // --- BATCH 2: 10 STATEWIDE REAL UTAH INTERSECTIONS ---
  {
    id: 'sr118-i70bus-w1300s-richfield',
    category: 'intersection',
    name: 'SR-118 / I-70 Bus. & W 1300 S',
    city: 'Richfield',
    description: 'Skewed 4-way arterial intersection in Richfield with a large triangular channelized right-turn slip lane connecting W 1300 S to I-70 Business Loop',
    tags: ['Richfield', 'SR-118', 'Large Split Island', 'Skewed'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 172;
      inter.skewAngleDeg = 105;
      inter.label = 'SR-118 & W 1300 S';
      inter.profile.speedLimit = 45;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 5 }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'double_yellow', sidewalkWidth: 5 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, rightTurnSlipLane: true, slipLaneStyle: 'large_split', crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 5 }),
        south: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 5 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'I-70 Business Loop (West)';
      extW.block.length = 64;
      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'W 1300 S (East)';
      extE.block.length = 64;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'SR-118 / I-70 Business & W 1300 S — Richfield, UT',
          subtitle: 'Skewed 105° Junction · Large Channelized Right-Turn Slip Island · TWLTL Arterial Approaches',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'w-telegraph-green-spring-washington',
    category: 'intersection',
    name: 'W Telegraph St & Green Spring Dr',
    city: 'Washington',
    description: 'High-volume 4-way commercial arterial intersection in Washington with dual left-turn bays, right-turn pockets, parallel crosswalks & grass park strips',
    tags: ['Washington', '4-Way Arterial', 'Dual Lefts', 'Parallel X-Walk'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 160;
      inter.skewAngleDeg = 98;
      inter.label = 'W Telegraph St & Green Spring Dr';
      inter.profile.speedLimit = 40;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        south: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'Green Spring Dr (West)';
      extW.block.length = 64;
      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'Green Spring Dr (East)';
      extE.block.length = 64;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'W Telegraph St & Green Spring Dr — Washington, UT',
          subtitle: 'Dual Left-Turn Bays · Right-Turn Pockets · Raised Medians · Parallel Crosswalks',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'i15-st-george-blvd-ddi',
    category: 'interstate',
    name: 'I-15 & St. George Blvd (DDI)',
    city: 'St. George',
    description: 'Diverging Diamond Interchange (Exit 8) at I-15 & St. George Blvd in St. George with left-hand crossover bridge and free-flow ramps',
    tags: ['St. George', 'I-15 DDI', 'Exit 8', 'Diverging Diamond'],
    build: () => {
      const appW = createDefaultBlock('urban_street', 46, 60);
      appW.length = 66;
      appW.label = 'St. George Blvd (West)';
      appW.driveways = [];
      appW.profile.speedLimit = 40;
      appW.profile.medianType = 'raised';
      appW.profile.medianWidth = 6;
      appW.profile.top = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });
      appW.profile.bottom = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });

      const ddi = createDefaultBlock('ddi', 180, 60);
      ddi.length = 172;
      ddi.label = 'I-15 & St. George Blvd (DDI)';
      ddi.profile.speedLimit = 40;

      const appE = createDefaultBlock('urban_street', 314, 60);
      appE.length = 66;
      appE.label = 'St. George Blvd / Red Cliffs Dr (East)';
      appE.driveways = [];
      appE.profile.speedLimit = 40;
      appE.profile.medianType = 'raised';
      appE.profile.medianWidth = 6;
      appE.profile.top = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });
      appE.profile.bottom = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 6, parkStripWidth: 4 });

      const conns = [];
      const c1 = createConnection(appW, 'east', ddi, 'west', 'c-sg-w');
      const c2 = createConnection(ddi, 'east', appE, 'west', 'c-sg-e');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([appW, ddi, appE], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'I-15 & St. George Blvd (Exit 8 DDI) — St. George, UT',
          subtitle: 'UDOT Diverging Diamond Interchange · Crossover Signals · Free-Flow Ramp Terminals',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'us189-university-pkwy-provo',
    category: 'intersection',
    name: 'US-189 (University Ave) & E University Pkwy',
    city: 'Provo',
    description: 'BYU-area 4-way urban arterial intersection in Provo with a sweeping curved W University Pkwy approach, raised medians & grass park strips',
    tags: ['Provo', 'US-189', 'Curved Approach', 'BYU'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 194, 64);
      inter.length = 148;
      inter.label = 'US-189 & E University Pkwy';
      inter.profile.speedLimit = 40;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
        south: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 6 }),
      };

      const crvW = spawnExtensionFromPort(inter, 'west', 'curve_right')!;
      crvW.block.label = 'W University Pkwy (Curved)';
      crvW.block.curveAngleDeg = 30;
      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'E University Pkwy';
      extE.block.length = 68;

      const rec = reconcileConnections([inter, crvW.block, extE.block], [crvW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'US-189 (University Ave) & E University Pkwy — Provo, UT',
          subtitle: 'Curved West Arterial Approach · Raised Medians · Turn Pockets · 6\' Grass Park Strips',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 's-state-st-e-university-pkwy-orem',
    category: 'intersection',
    name: 'S State St & E University Pkwy',
    city: 'Orem',
    description: 'Major 6-lane × 6-lane regional arterial intersection at University Place in Orem with dual left-turn bays on all 4 legs & right-turn pockets',
    tags: ['Orem', '6×6 Arterial', 'Dual Lefts All Legs', 'US-89'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 172;
      inter.label = 'S State St & E University Pkwy';
      inter.profile.speedLimit = 45;
      inter.legs = {
        west: makeLeg({ lanesIn: 3, lanesOut: 3, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        east: makeLeg({ lanesIn: 3, lanesOut: 3, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        north: makeLeg({ lanesIn: 3, lanesOut: 3, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
        south: makeLeg({ lanesIn: 3, lanesOut: 3, leftTurnLanes: 2, rightTurnLanes: 1, crosswalkStyle: 'parallel', medianType: 'raised', medianWidth: 6, sidewalkWidth: 6, parkStripWidth: 5 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'S State St (US-89 North)';
      extW.block.length = 64;
      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'S State St (US-89 South)';
      extE.block.length = 64;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'S State St & E University Pkwy — Orem, UT',
          subtitle: 'Major 6-Lane × 6-Lane Arterial · Dual Left-Turn Bays on All 4 Approaches · Raised Medians',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'us191-main-st-vernal-ave-vernal',
    category: 'intersection',
    name: 'US-191 (Main St) & S Vernal Ave',
    city: 'Vernal',
    description: 'Historic downtown Vernal 4-way intersection of US-191 (W/E Main St) & S Vernal Ave with on-street curbside parking, wide sidewalks & parallel crosswalks',
    tags: ['Vernal', 'US-191', 'Downtown Main St', 'On-Street Parking'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 128;
      inter.label = 'Main St (US-191) & Vernal Ave';
      inter.profile.speedLimit = 30;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 8 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 8 }),
        north: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'double_yellow', sidewalkWidth: 8 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'double_yellow', sidewalkWidth: 8 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'W Main St (Downtown)';
      extW.block.length = 72;
      extW.block.profile.top.parkingLane = true;
      extW.block.profile.bottom.parkingLane = true;

      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'E Main St (US-40)';
      extE.block.length = 72;
      extE.block.profile.top.parkingLane = true;
      extE.block.profile.bottom.parkingLane = true;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'US-191 (Main St) & S Vernal Ave — Vernal, UT',
          subtitle: 'Downtown Main Street 4-Way · Curbside Parking · 8\' Downtown Sidewalks · Parallel Crosswalks',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'us6-carbon-ave-diamond-price',
    category: 'interstate',
    name: 'US-6 & Carbon Ave / E 600 S (Diamond)',
    city: 'Price',
    description: 'Conventional Diamond Interchange in Price where Carbon Ave (SR-10) passes under US-6 between two ramp-terminal intersections with pork-chop slip ramp',
    tags: ['Price', 'US-6', 'Diamond Interchange', 'SR-10 Carbon Ave'],
    build: () => {
      const termN = createDefaultBlock('intersection_4way', 84, 62);
      termN.length = 112;
      termN.label = 'Carbon Ave & US-6 WB Ramps';
      termN.profile.speedLimit = 40;
      termN.legs = {
        west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, rightTurnSlipLane: true, slipLaneStyle: 'pork_chop', crosswalkStyle: 'parallel', sidewalkWidth: 5 }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', sidewalkWidth: 5 }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
      };

      const bridge = createDefaultBlock('bridge_river', 190, 62);
      bridge.length = 88;
      bridge.label = 'US-6 Overpass Bridge';
      bridge.bridgeCrossing = 'roadway';
      bridge.riverWidthFt = 42;
      bridge.riverAngleDeg = 8;
      bridge.profile.speedLimit = 40;
      bridge.profile.medianType = 'double_yellow';
      bridge.profile.top = makeSideSpec({ lanes: 1, shoulderWidth: 6, curbAndGutter: false, sidewalkWidth: 5 });
      bridge.profile.bottom = makeSideSpec({ lanes: 1, shoulderWidth: 6, curbAndGutter: false, sidewalkWidth: 5 });

      const termS = createDefaultBlock('intersection_4way', 296, 62);
      termS.length = 112;
      termS.label = 'Carbon Ave & US-6 EB Ramps';
      termS.profile.speedLimit = 40;
      termS.legs = {
        west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', sidewalkWidth: 5 }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', sidewalkWidth: 5 }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
      };

      const conns = [];
      const c1 = createConnection(termN, 'east', bridge, 'west', 'c-pr1-1');
      const c2 = createConnection(bridge, 'east', termS, 'west', 'c-pr1-2');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([termN, bridge, termS], conns, bridge.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'US-6 & Carbon Ave / E 600 S (Diamond) — Price, UT',
          subtitle: 'Conventional Diamond Interchange · WB/EB Ramp Terminals · US-6 Roadway Overpass',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'us6-us191-westwood-blvd-diamond-price',
    category: 'interstate',
    name: 'US-6 / US-191 & Westwood Blvd (Diamond)',
    city: 'Price',
    description: 'Skewed Diamond Interchange on US-6 / US-191 & Westwood Blvd near the Price River with dual ramp terminals & overpass structure',
    tags: ['Price', 'US-6 / US-191', 'Diamond Interchange', 'Westwood Blvd'],
    build: () => {
      const termW = createDefaultBlock('intersection_4way', 82, 62);
      termW.length = 112;
      termW.skewAngleDeg = 104;
      termW.label = 'Westwood Blvd & US-6 SB Ramps';
      termW.profile.speedLimit = 40;
      termW.legs = {
        west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, rightTurnSlipLane: true, slipLaneStyle: 'pork_chop', hasCrosswalk: false, sidewalkWidth: 0 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
      };

      const bridge = createDefaultBlock('bridge_river', 190, 62);
      bridge.length = 92;
      bridge.label = 'US-6 / US-191 Overpass';
      bridge.bridgeCrossing = 'roadway';
      bridge.riverWidthFt = 46;
      bridge.riverAngleDeg = 14;
      bridge.profile.speedLimit = 45;
      bridge.profile.medianType = 'double_yellow';
      bridge.profile.top = makeSideSpec({ lanes: 1, shoulderWidth: 6, curbAndGutter: false, sidewalkWidth: 0 });
      bridge.profile.bottom = makeSideSpec({ lanes: 1, shoulderWidth: 6, curbAndGutter: false, sidewalkWidth: 0 });

      const termE = createDefaultBlock('intersection_4way', 298, 62);
      termE.length = 112;
      termE.skewAngleDeg = 104;
      termE.label = 'Westwood Blvd & US-6 NB Ramps';
      termE.profile.speedLimit = 40;
      termE.legs = {
        west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, rightTurnSlipLane: true, slipLaneStyle: 'pork_chop', hasCrosswalk: false, sidewalkWidth: 0 }),
      };

      const conns = [];
      const c1 = createConnection(termW, 'east', bridge, 'west', 'c-pr2-1');
      const c2 = createConnection(bridge, 'east', termE, 'west', 'c-pr2-2');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([termW, bridge, termE], conns, bridge.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'US-6 / US-191 & Westwood Blvd (Diamond) — Price, UT',
          subtitle: 'Skewed Rural Diamond Interchange · SB/NB Ramp Terminals · US-6 / US-191 Overpass',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'us191-arches-entrance-moab',
    category: 'rural_highway',
    name: 'US-191 & Arches Nat\'l Park Entrance Rd',
    city: 'Moab',
    description: 'High-speed 4-lane US-191 rural T-intersection in Moab meeting Arches National Park Entrance Rd, crossed by the paved Moab Canyon Pathway trail',
    tags: ['Moab', 'US-191', 'Arches Nat\'l Park', 'Moab Canyon Pathway'],
    build: () => {
      const tInt = createDefaultBlock('intersection_t', 94, 62);
      tInt.length = 136;
      tInt.rotation = 90;
      tInt.tBranchSide = 'north';
      tInt.label = 'US-191 & Arches Entrance Rd';
      tInt.showTrafficSignals = false;
      tInt.profile.roadClass = 'rural';
      tInt.profile.speedLimit = 65;
      tInt.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, hasCrosswalk: false, sidewalkWidth: 0, medianType: 'painted', medianWidth: 8 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 1, hasCrosswalk: false, sidewalkWidth: 0, medianType: 'painted', medianWidth: 8 }),
        north: makeLeg({ enabled: true, lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 1, hasCrosswalk: false, sidewalkWidth: 0 }),
        south: makeLeg({ enabled: false, lanesIn: 0, lanesOut: 0, hasCrosswalk: false, sidewalkWidth: 0 }),
      };

      const trail = createDefaultBlock('trail_crossing', 202, 62);
      trail.length = 72;
      trail.label = 'Moab Canyon Pathway Crossing';
      trail.trailCrosswalkStyle = 'continental';
      trail.hasRrfbBeacons = true;
      trail.profile.roadClass = 'rural';
      trail.profile.speedLimit = 35;
      trail.profile.medianType = 'double_yellow';
      trail.profile.top = makeSideSpec({ lanes: 1, shoulderWidth: 4, curbAndGutter: false, sidewalkWidth: 0 });
      trail.profile.bottom = makeSideSpec({ lanes: 1, shoulderWidth: 4, curbAndGutter: false, sidewalkWidth: 0 });

      const crv = spawnExtensionFromPort(trail, 'east', 'curve_left')!;
      crv.block.label = 'Arches Entrance Rd (Curve)';
      crv.block.curveAngleDeg = 45;

      const conns = [];
      const c1 = createConnection(tInt, 'north', trail, 'west', 'c-arch-1');
      if (c1) conns.push(c1);
      conns.push(crv.connection);

      const rec = reconcileConnections([tInt, trail, crv.block], conns, tInt.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'US-191 & Arches National Park Entrance Rd — Moab, UT',
          subtitle: '65 mph Divided US-191 T-Intersection → Moab Canyon Pathway Trail Crossing → Curved Park Entrance',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'us191-main-st-w100n-moab',
    category: 'intersection',
    name: 'US-191 (Main St) & W 100 N',
    city: 'Moab',
    description: 'Downtown Moab 4-way intersection on US-191 (Main St) & W 100 N with TWLTL, curbside parking, wide downtown sidewalks & parallel crosswalks',
    tags: ['Moab', 'US-191', 'Downtown Main St', 'On-Street Parking'],
    build: () => {
      const inter = createDefaultBlock('intersection_4way', 180, 62);
      inter.length = 128;
      inter.label = 'US-191 (Main St) & W 100 N';
      inter.profile.speedLimit = 30;
      inter.legs = {
        west: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 8 }),
        east: makeLeg({ lanesIn: 2, lanesOut: 2, leftTurnLanes: 1, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'twltl', medianWidth: 12, sidewalkWidth: 8 }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'double_yellow', sidewalkWidth: 7 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, crosswalkStyle: 'parallel', medianType: 'double_yellow', sidewalkWidth: 7 }),
      };

      const extW = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
      extW.block.label = 'US-191 Main St (North)';
      extW.block.length = 72;
      extW.block.profile.top.parkingLane = true;
      extW.block.profile.bottom.parkingLane = true;

      const extE = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
      extE.block.label = 'US-191 Main St (South)';
      extE.block.length = 72;
      extE.block.profile.top.parkingLane = true;
      extE.block.profile.bottom.parkingLane = true;

      const rec = reconcileConnections([inter, extW.block, extE.block], [extW.connection, extE.connection], inter.id);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'US-191 (Main St) & W 100 N — Moab, UT',
          subtitle: 'Downtown Moab 4-Way Arterial · TWLTL · Curbside Parking · Wide Sidewalks & Parallel Crosswalks',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },

  // =========================================================================
  // RURAL HIGHWAY PRESETS (4)
  // =========================================================================
  {
    id: 'rural-passing',
    category: 'rural_highway',
    name: 'Utah 2-Lane Rural Passing Highway (2+1)',
    description: '2-Lane Rural Highway w/ 6\' Shoulders & Rumble Strips → Auto-Connected 3-Lane Passing Zone & Merge Arrows',
    tags: ['2+1 Passing Lane', '6\' Shoulders', 'Rumble Strips', 'Fig. 3B-14 Merge'],
    build: () => {
      const r1 = createDefaultBlock('rural_highway', 52, 57.6);
      r1.length = 68;
      r1.label = 'SR-191 West (2-Lane)';

      const pass = createDefaultBlock('rural_passing_lane', 152, 57.6);
      pass.length = 86;
      pass.label = 'EB Passing Lane (2+1)';

      const r2 = createDefaultBlock('rural_highway', 252, 57.6);
      r2.length = 68;
      r2.label = 'SR-191 East (2-Lane)';

      const conns = [];
      const c1 = createConnection(r1, 'east', pass, 'west', 'c-r1-p');
      const c2 = createConnection(pass, 'east', r2, 'west', 'c-p-r2');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const reconciled = reconcileConnections([r1, pass, r2], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Utah Rural Passing Highway (2+1)',
          subtitle: 'Auto Lane-Add & MUTCD Fig. 3B-14 Merge Arrows w/ Paved Shoulders & Rumble Strips',
          visualStyle: 'textured',
        }),
        blocks: reconciled.blocks,
        connections: reconciled.connections,
        workZones: [],
      };
    },
  },
  {
    id: 'utah-canyon-bridge',
    category: 'rural_highway',
    name: 'Utah Canyon Highway, River Bridge & Escape Ramp',
    description: 'Winding canyon road (sculpted rock + river + guardrail) → River Bridge w/ OM-3 markers → Connected Runaway Truck Ramp',
    tags: ['Canyon S-Curve', 'River Bridge', 'Runaway Truck Ramp', 'Guardrail'],
    build: () => {
      const cyn = createDefaultBlock('canyon_road', 62, 52);
      cyn.length = 108;
      cyn.canyonAmplitudeFt = 13;
      cyn.canyonRockSide = 'top';
      cyn.canyonRiverSide = 'bottom';
      cyn.canyonBarrierType = 'guardrail';
      cyn.profile.top.shoulderWidth = 6;
      cyn.profile.bottom.shoulderWidth = 6;
      cyn.label = 'Parleys / Provo Canyon Curve';

      const brg = createDefaultBlock('bridge_river', 172, 52);
      brg.length = 96;
      brg.bridgeCrossing = 'river';
      brg.riverWidthFt = 44;
      brg.riverAngleDeg = 16;
      brg.label = 'Canyon River Bridge';

      const rtr = createDefaultBlock('runaway_truck_ramp', 284, 52);
      rtr.length = 112;
      rtr.escapeGradePercent = 6;
      rtr.label = 'Runaway Truck Ramp (6%)';

      const conns = [];
      const c1 = createConnection(cyn, 'east', brg, 'west', 'c-cb');
      const c2 = createConnection(brg, 'east', rtr, 'west', 'c-br');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([cyn, brg, rtr], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Utah Canyon Corridor — River Bridge & Runaway Truck Ramp',
          subtitle: 'Winding Canyon S-Curve, Continuous 6\' Shoulders, OM-3 Bridge Markers & Gravel Arrester Bed',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [
          createRoadsideAsset('ttc_flagger', rec.blocks[0].x - 36, 68),
          createRoadsideAsset('ttc_sign_rwa', rec.blocks[0].x - 46, 72),
        ],
        dimensions: [],
      };
    },
  },
  {
    id: 'rural-turnbay-crossroad',
    category: 'rural_highway',
    name: 'Rural Highway Crossroad with Left & Right Turn Bays',
    description: 'High-speed 55 mph 2-lane rural highway flaring for painted channelized left/right turn pockets at a county crossroad',
    tags: ['55 mph Rural', 'Turn Pockets', 'Painted Median', 'Green Book Ch. 9'],
    build: () => {
      const rw = createDefaultBlock('rural_highway', 56, 56);
      rw.length = 80;
      rw.label = 'US-89 West Approach';
      rw.profile.medianType = 'double_yellow';
      rw.profile.centerlineRumbleStrips = true;

      const xrd = createDefaultBlock('intersection_4way', 178, 56);
      xrd.length = 112;
      xrd.label = 'County Crossroad & Turn Bays';
      xrd.showTrafficSignals = false;
      xrd.legs = {
        west: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 1, bikeLane: false, hasCrosswalk: false, sidewalkWidth: 0, medianType: 'painted', medianWidth: 6 }),
        east: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 1, rightTurnLanes: 1, bikeLane: false, hasCrosswalk: false, sidewalkWidth: 0, medianType: 'painted', medianWidth: 6 }),
        north: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, bikeLane: false, hasCrosswalk: false, sidewalkWidth: 0 }),
        south: makeLeg({ lanesIn: 1, lanesOut: 1, leftTurnLanes: 0, rightTurnLanes: 0, bikeLane: false, hasCrosswalk: false, sidewalkWidth: 0 }),
      };

      const re = createDefaultBlock('rural_highway', 300, 56);
      re.length = 80;
      re.label = 'US-89 East Departure';
      re.profile.medianType = 'double_yellow';
      re.profile.centerlineRumbleStrips = true;

      const conns = [];
      const c1 = createConnection(rw, 'east', xrd, 'west', 'c-rx-w');
      const c2 = createConnection(xrd, 'east', re, 'west', 'c-rx-e');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([rw, xrd, re], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Rural Highway Crossroad with Channelized Turn Bays',
          subtitle: 'AASHTO Green Book Ch. 9 High-Speed Rural Left-Turn & Right-Turn Deceleration Pockets',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
  {
    id: 'rural-divided-expressway',
    category: 'rural_highway',
    name: 'Divided 4-Lane Rural Expressway & River Bridge',
    description: '65 mph divided rural highway with high-tension cable median barrier, 8\' shoulders, rumble strips & 4-lane river bridge',
    tags: ['65 mph Divided', 'Cable Barrier', '4-Lane Bridge', '8\' Shoulders'],
    build: () => {
      const expW = createDefaultBlock('rural_highway', 60, 56);
      expW.length = 86;
      expW.label = 'US-6 Divided West (4-Lane)';
      expW.profile.speedLimit = 65;
      expW.profile.medianType = 'cable_barrier';
      expW.profile.medianWidth = 10;
      expW.profile.top = makeSideSpec({ lanes: 2, shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });
      expW.profile.bottom = makeSideSpec({ lanes: 2, shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });

      const brg = createDefaultBlock('bridge_river', 180, 56);
      brg.length = 104;
      brg.label = 'Price River Divided Bridge';
      brg.riverWidthFt = 48;
      brg.profile.speedLimit = 65;
      brg.profile.medianType = 'jersey_barrier';
      brg.profile.medianWidth = 6;
      brg.profile.top = makeSideSpec({ lanes: 2, shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });
      brg.profile.bottom = makeSideSpec({ lanes: 2, shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });

      const expE = createDefaultBlock('rural_highway', 302, 56);
      expE.length = 86;
      expE.label = 'US-6 Divided East (4-Lane)';
      expE.profile.speedLimit = 65;
      expE.profile.medianType = 'cable_barrier';
      expE.profile.medianWidth = 10;
      expE.profile.top = makeSideSpec({ lanes: 2, shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });
      expE.profile.bottom = makeSideSpec({ lanes: 2, shoulderWidth: 8, rumbleStrips: true, curbAndGutter: false, sidewalkWidth: 0 });

      const conns = [];
      const c1 = createConnection(expW, 'east', brg, 'west', 'c-exp-w');
      const c2 = createConnection(brg, 'east', expE, 'west', 'c-exp-e');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
      const rec = reconcileConnections([expW, brg, expE], conns);

      return {
        version: 1,
        sheet: defaultSheetSettings({
          title: 'Divided 4-Lane Rural Expressway & River Crossing',
          subtitle: 'High-Tension Cable Median Barrier, 8\' Paved Shoulders, Rumble Strips & Divided Concrete Bridge',
          scaleMode: 'fit_to_page',
          visualStyle: 'textured',
        }),
        blocks: rec.blocks,
        connections: rec.connections,
        workZones: [],
        assets: [],
        dimensions: [],
      };
    },
  },
];

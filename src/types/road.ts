export type VisualStyle = 'textured' | 'vector' | 'engineering';
export type StandardsProfile = 'udot' | 'fhwa';
export type DisplayUnit = 'ft' | 'in';
export type ScaleMode = 'real_life' | 'fit_to_page' | 'tabletop';
export type UiMode = 'simple' | 'engineer';
export type DwsColor = 'yellow' | 'charcoal';
export type CrosswalkStyle =
  | 'continental'
  | 'ladder'
  | 'parallel'
  | 'zebra'
  | 'bar_pairs'
  | 'utah_school'
  | 'raised_table'
  | 'brick_aesthetic'
  | 'bike_crossbike';
export type RampType = 'perpendicular_dual' | 'diagonal_apex' | 'parallel' | 'blended';
export type RoadClass = 'urban' | 'rural' | 'freeway';
export type RoadsideBarrierType = 'none' | 'guardrail' | 'concrete' | 'cable' | 'delineators';

export type MedianType =
  | 'none'
  | 'double_yellow'
  | 'passing_both'
  | 'passing_eb'
  | 'passing_wb'
  | 'twltl'
  | 'flex_lane'
  | 'painted'
  | 'raised'
  | 'jersey_barrier'
  | 'cable_barrier'
  | 'depressed_grass'
  | 'light_rail';

export type HovType = 'continuous' | 'buffer_double_white' | 'express_dotted_access' | 'barrier';
export type BikeTreatment = 'none' | 'mixing_zone' | 'keyhole_pocket';

export type BlockType =
  | 'urban_street'
  | 'intersection_4way'
  | 'intersection_t'
  | 'roundabout'
  | 'rural_highway'
  | 'rural_passing_lane'
  | 'interstate'
  | 'exit_ramp'
  | 'entrance_ramp'
  | 'ddi'
  | 'spui'
  | 'cfi'
  | 'bridge_river'
  | 'runaway_truck_ramp'
  | 'canyon_road'
  | 'median_bus_station'
  | 'curve'
  | 'trail_crossing';

export type ExitRampType =
  | 'tapered_1lane'
  | 'parallel_decel_1lane'
  | 'lane_drop_1lane'
  | 'two_lane_optional'
  | 'two_lane_drop'
  | 'left_exit'
  | 'loop_exit'
  | 'cd_split';

export type EntranceRampType =
  | 'tapered_1lane'
  | 'parallel_accel_1lane'
  | 'lane_add_1lane'
  | 'two_lane_tapered_merge'
  | 'two_lane_parallel_add'
  | 'left_hov_slip'
  | 'loop_entrance'
  | 'metered_hov_bypass';

export type PortId = 'west' | 'east' | 'north' | 'south' | 'ramp' | 'ramp_top';

export type LayerKey =
  | 'landscape'
  | 'asphalt'
  | 'curbs'
  | 'colored'
  | 'rail'
  | 'markings'
  | 'ramps'
  | 'utilities'
  | 'lighting'
  | 'assets'
  | 'workZones'
  | 'solution'
  | 'dimensions'
  | 'annotations';

export interface SideSpec {
  lanes: number; // through lanes (1..5)
  leftTurnLanes: number; // 0..2
  rightTurnLanes: number; // 0..2
  hovLane: boolean;
  hovType: HovType;
  busLane: boolean;
  busRedPaint: boolean;
  busWidth?: number; // ft (default 11-12, UTA min 11)
  busMedianBufferWidth?: number; // ft separator between median bus/LRT and through lanes (aligns with carved intersection left-turn bays)
  bikeLane: boolean;
  bikeGreenPaint: boolean;
  bikeWidth: number; // ft (4..7)
  bikeBufferWidth: number; // ft (0..3)
  parkingLane: boolean;
  parkingWidth: number; // ft (7..9)
  shoulderWidth: number; // ft (0..12)
  rumbleStrips: boolean;
  barrierType?: RoadsideBarrierType;
  curbAndGutter: boolean; // 2'-6" UDOT Type A/B curb & gutter pan
  sidewalkWidth: number; // ft (0..10)
  parkStripWidth: number; // ft (0..8)
  multipurposeTrail: boolean;
  trailWidth: number; // ft (8..12)
}

export interface CrossSectionProfile {
  roadClass: RoadClass;
  speedLimit: number; // mph (20..80)
  laneWidth: number; // ft (10..12)
  medianType: MedianType;
  medianWidth: number; // ft (0..24)
  flexLaneCount?: 1 | 2; // for UDOT Flex Lanes (Pioneer Crossing / 5400 S)
  flexDirection?: 'eb' | 'wb'; // active reversible flow direction
  centerlineRumbleStrips?: boolean; // UDOT rural highway centerline rumble strips
  lightRail: boolean;
  lightRailDynamicEnvelope: boolean;
  lightRailPlatform: boolean;
  top: SideSpec; // negative y side (WB / NB)
  bottom: SideSpec; // positive y side (EB / SB)
}

export interface DrivewayConfig {
  id: string;
  side: 'top' | 'bottom';
  offsetRatio: number; // 0.12..0.88 along block length
  widthFt: number; // 18..40 commercial driveway
  flareFt: number; // 4..10
  rightInRightOut: boolean;
}

export interface BusStopConfig {
  id: string;
  side: 'top' | 'bottom';
  offsetRatio: number; // 0.15..0.85
  pulloutBay: boolean; // true = recessed bus turnout bay; false = traditional curbside stop
  hasShelter: boolean;
  lengthFt: number; // default 36-50
}

export interface IntersectionLegConfig {
  enabled: boolean;
  lanesIn: number;
  lanesOut: number;
  leftTurnLanes: number;
  rightTurnLanes: number;
  busLane: boolean;
  busRedPaint: boolean;
  bikeLane: boolean;
  bikeGreenPaint: boolean;
  bikeTreatment: BikeTreatment;
  twoStageBikeBox: boolean;
  medianType: MedianType;
  medianWidth: number;
  crosswalkStyle: CrosswalkStyle;
  hasCrosswalk: boolean;
  sidewalkWidth: number;
  parkStripWidth?: number; // ft grass utility park strip between curb & sidewalk (0..10)
  rightTurnSlipLane?: boolean; // channelized right-turn bypass lane with triangular island
  slipLaneStyle?: 'pork_chop' | 'large_split'; // compact MUTCD pork-chop or large landscaped split ramp
  multipurposeTrail: boolean;
  curbRadiusFt: number;
  lightRail: boolean;
  turnBayLengthFt?: number;
}

export interface RoadBlock {
  id: string;
  type: BlockType;
  label: string;
  x: number; // world ft, anchor center of block
  y: number; // world ft, centerline Y
  rotation: number; // degrees
  length: number; // tabletop world ft along primary axis (west -> east)
  realLengthFt?: number; // real-life AASHTO/MUTCD length (used in real_life & fit_to_page modes + tabletop callout!)
  profile: CrossSectionProfile;

  // Urban & street options
  driveways?: DrivewayConfig[];
  busStops?: BusStopConfig[]; // traditional right-side bus stops (non-bus-lane)
  showBreakMarks?: boolean;
  passingDirection?: 'eb' | 'wb'; // for rural_passing_lane

  // Intersection options
  legs?: {
    west: IntersectionLegConfig;
    east: IntersectionLegConfig;
    north: IntersectionLegConfig;
    south: IntersectionLegConfig;
  };
  skewAngleDeg?: number; // 60..120 (90 = standard orthogonal)
  rampType?: RampType;
  dwsColor?: DwsColor;
  showTrafficSignals?: boolean;
  tBranchSide?: 'south' | 'north';
  lightRailAxis?: 'ew' | 'ns';

  // Roundabout options
  roundaboutLanes?: 1 | 2;
  roundaboutDiameterFt?: number;
  roundaboutLegs?: 3 | 4;
  roundaboutBypassLane?: boolean;
  truckApronWidthFt?: number;

  // Ramp options
  exitRampDesign?: ExitRampType;
  entranceRampDesign?: EntranceRampType;
  rampSide?: 'bottom' | 'top' | 'both'; // allow ramps on EB, WB, or BOTH sides!
  rampLanes?: 1 | 2;
  expressDottedAccess?: boolean;
  goreChevrons?: boolean;
  rampAngleDeg?: number;

  // Curve options
  curveAngleDeg?: 30 | 45 | 90;
  curveDirection?: 'right' | 'left';
  curveRadiusFt?: number;

  // Trail crossing options
  trailCrosswalkStyle?: CrosswalkStyle;
  hasRrfbBeacons?: boolean;

  // DDI / SPUI / CFI options
  ddiCrossoverAngleDeg?: number;
  cfiDisplacedBothSides?: boolean;
  cfiRightTurnSlip?: boolean;

  // Bridge / River Crossing options
  bridgeCrossing?: 'river' | 'roadway' | 'canyon_gorge';
  riverWidthFt?: number;
  riverAngleDeg?: number; // skew of river under bridge (-35..35)
  bridgeGuardrailApproach?: boolean;

  // Canyon Roadway Shaping options
  canyonAmplitudeFt?: number; // lateral S-curve swing (0..26 ft)
  canyonWaves?: 1 | 2; // single S-bend or double S-curve
  canyonRockSide?: 'top' | 'bottom' | 'both';
  canyonRiverSide?: 'none' | 'top' | 'bottom';
  canyonBarrierType?: RoadsideBarrierType;

  // Runaway Truck Ramp options
  escapeRampSide?: 'bottom' | 'top';
  escapeRampLengthFt?: number;
  escapeGradePercent?: number; // e.g. 6% downgrade callout

  // Median BRT / Bus Station (Right-Side Door Crossover!) options
  stationPlatformLengthFt?: number;
  stationHasCanopy?: boolean;
  stationCrossoverMode?: 'bus_crossover' | 'trax_center';

  // Phase 2: Corridor, Stationing & Swept-Path metadata
  corridorId?: string;
  corridorName?: string;
  stationStartFt?: number;
  sweptPathCheck?: SweptPathConfig;

  // Phase 3: OpenRoads Civil Suite (Subsurface Utilities, Lighting, ROW, Walls & Earthwork)
  utilities?: UtilityRunConfig[];
  lighting?: LightingConfig;
  civilFeatures?: CivilCorridorFeatures;
}

export type UtilityKind = 'water' | 'storm' | 'sewer' | 'gas' | 'electric' | 'fiber_its';
export type SueQualityLevel = 'QL-A' | 'QL-B' | 'QL-C' | 'QL-D';

export interface UtilityRunConfig {
  id: string;
  kind: UtilityKind;
  offsetFt: number; // signed lateral ft from road centerline (- = top/WB, + = bottom/EB)
  label: string; // e.g. '8" WATER', '2" UDOT ITS'
  sueLevel: SueQualityLevel;
  depthFt?: number;
  hasManholes?: boolean;
}

export type LightingLayout =
  | 'none'
  | 'curbside_staggered'
  | 'curbside_opposite'
  | 'median_double'
  | 'high_mast';

export interface LightingConfig {
  layout: LightingLayout;
  spacingFt: number; // default 120 urban / 200 freeway
  showLightPools?: boolean;
}

export interface CivilCorridorFeatures {
  showRowLines?: boolean;
  rowOffsetFt?: number; // extra offset beyond outer sidewalk/shoulder (default 10 ft)
  pueOffsetFt?: number; // Public Utility Easement inset from ROW (0 = off, default 10)
  soundWallSide?: 'none' | 'top' | 'bottom' | 'both';
  retainingWallSide?: 'none' | 'top' | 'bottom' | 'both';
  cutFillSlopes?: 'none' | 'cut' | 'fill' | 'both';
  culvertCount?: number; // 0..3 cross-road culverts
}

export type DesignVehicleId = 'none' | 'P' | 'BUS-40' | 'WB-67';

export interface SweptPathConfig {
  vehicle: DesignVehicleId;
  leg: IntersectionLegKey;
  movement: 'right' | 'left';
}

export type IntersectionLegKey = 'west' | 'east' | 'north' | 'south';

export interface EdgeBand {
  offset0: number; // signed lateral ft in outward-port frame (negative = left, positive = right)
  offset1: number;
  width: number;
  kind:
    | 'median'
    | 'hov'
    | 'hov_buffer'
    | 'bus'
    | 'bus_buffer'
    | 'left_turn'
    | 'thru'
    | 'right_turn'
    | 'bike_buffer'
    | 'bike'
    | 'parking'
    | 'shoulder'
    | 'curb'
    | 'park_strip'
    | 'sidewalk'
    | 'trail';
  side: 'left' | 'right' | 'center';
}

export interface CrossSectionEdgeContract {
  medianHalfWidth: number;
  asphaltLeft: number; // negative
  asphaltRight: number; // positive
  outerLeft: number; // negative
  outerRight: number; // positive
  bands: EdgeBand[];
}

export interface Port {
  blockId: string;
  portId: PortId;
  x: number;
  y: number;
  angleDeg: number;
  /** World-space angle (deg) toward which `profile.bottom` (+y) points. Used for twist-free transitions. */
  bottomNormalDeg: number;
  profile: CrossSectionProfile;
  /** Canonical outward-oriented lateral band contract (Phase 1 flush seams + Phase 2 dynamic junctions). */
  edgeContract?: CrossSectionEdgeContract;
  role?: 'mainline' | 'ramp' | 'cross_street';
}

export type TransitionKind =
  | 'flush'
  | 'lane_add'
  | 'lane_drop'
  | 'weaving_aux'
  | 'cross_section_change';

export interface TransitionSpec {
  kind: TransitionKind;
  topDelta: number;
  bottomDelta: number;
  medianChange: boolean;
  curbShoulderChange: boolean;
  bikeBusChange: boolean;
  recommendedLengthFt: number;
  realMutcdTaperFt: number;
  summary: string;
  citation: string;
}

export type ConnectionSyncMode = 'linked' | 'independent';

export interface Connection {
  id: string;
  fromBlockId: string;
  fromPortId: PortId;
  toBlockId: string;
  toPortId: PortId;
  dropSide: 'outside' | 'inside';
  showMergeArrows: boolean;
  showBreakMarks: boolean;
  customLengthFt?: number;
  /** When 'linked', editing cross-section on either connected end keeps both flush at 0.0 ft offset. */
  syncMode?: ConnectionSyncMode;
  spec: TransitionSpec;
}

export type WorkZoneKind = 'excavation' | 'sidewalk_closure' | 'manhole' | 'rail_work' | 'lane_closure';

export interface WorkZoneOverlay {
  id: string;
  kind: WorkZoneKind;
  label: string;
  x: number;
  y: number;
  widthFt: number;
  heightFt: number;
  rotation: number;
}

export type RoadsideAssetKind =
  // Safety hardware
  | 'guardrail_run'
  | 'concrete_barrier_run'
  | 'cable_barrier_run'
  | 'crash_cushion_sand'
  | 'crash_cushion_quadguard'
  | 'gore_delineators'
  // Field inspection utility, lighting, ITS & transit assets
  | 'storm_inlet'
  | 'fire_hydrant'
  | 'aps_pushbutton'
  | 'bus_stop_shelter'
  | 'rail_crossing_gate'
  | 'utility_pole'
  | 'utility_manhole'
  | 'culvert_headwall'
  | 'streetlight_pole'
  | 'its_vms_gantry'
  | 'its_cctv_pole'
  | 'signal_cabinet'
  | 'hawk_beacon'
  // Permanent MUTCD Signing
  | 'sign_stop'
  | 'sign_yield'
  | 'sign_speed_limit'
  | 'sign_one_way'
  | 'sign_do_not_enter'
  | 'sign_signal_ahead'
  | 'sign_lane_ends'
  | 'sign_merge'
  | 'sign_ped_crossing'
  | 'sign_exit_gantry'
  // Instructor Solution Overlay TTC devices
  | 'ttc_cone_line'
  | 'ttc_arrow_board'
  | 'ttc_sign_rwa'
  | 'ttc_sign_lane_closed'
  | 'ttc_sign_detour'
  | 'ttc_temp_ramp'
  | 'ttc_barricade_t3'
  | 'ttc_flagger';

export interface RoadsideAsset {
  id: string;
  kind: RoadsideAssetKind;
  label: string;
  x: number;
  y: number;
  rotation: number;
  lengthFt?: number; // for linear barriers & cone lines
  isSolutionDevice?: boolean; // true = lives on Instructor Solution Overlay layer
}

export interface DimensionCallout {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  offsetFt: number;
  color: string;
}

export interface CustomBlockTemplate {
  id: string;
  name: string;
  savedAt: string;
  block: Omit<RoadBlock, 'id' | 'x' | 'y'>;
}

export interface SheetSettings {
  title: string;
  subtitle: string;
  widthIn: number; // default 72 (6 ft)
  heightIn: number; // default 24 (2 ft)
  displayUnit: DisplayUnit; // 'ft' or 'in'
  printedLaneWidthIn: number; // default 2.5 in per 12 ft lane
  scaleMode: ScaleMode; // 'real_life' | 'fit_to_page' | 'tabletop'
  uiMode: UiMode; // 'simple' | 'engineer'
  visualStyle: VisualStyle;
  standardsProfile: StandardsProfile;
  defaultDwsColor: DwsColor;
  showScaleBar: boolean;
  showStationTicks: boolean;
  stationIntervalFt: 25 | 50 | 100 | 200;
  showTitleBlock: boolean;
  showWorkZones: boolean;
  showTransitionBadges: boolean;
  showBreakIndicators: boolean;
  showRealDistanceCallouts: boolean;
  showRoadsideAssets: boolean;
  showSolutionOverlay: boolean;
  showDimensions: boolean;
  showEngineeringQa?: boolean;
  showUtilities?: boolean;
  showLighting?: boolean;
  showBomTable?: boolean;
  layerVisibility?: Partial<Record<LayerKey, boolean>>;
}

export interface ProjectState {
  version: 1;
  sheet: SheetSettings;
  blocks: RoadBlock[];
  connections: Connection[];
  workZones: WorkZoneOverlay[];
  assets?: RoadsideAsset[];
  dimensions?: DimensionCallout[];
}

export type SelectionState =
  | { type: 'block'; id: string; extraIds?: string[] }
  | { type: 'connection'; id: string }
  | { type: 'workzone'; id: string }
  | { type: 'asset'; id: string }
  | { type: 'dimension'; id: string }
  | null;

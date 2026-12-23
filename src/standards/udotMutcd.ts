import type {
  CrosswalkStyle,
  EntranceRampType,
  ExitRampType,
  RoadClass,
  SheetSettings,
} from '../types/road';

/**
 * FHWA MUTCD 11th Edition, AASHTO Green Book, PROWAG, and UDOT Standard Line Widths (feet).
 */
export const MUTCD_LINE = {
  normal4in: 4 / 12, // 0.333 ft — standard lane lines, centerlines
  edge6in: 6 / 12, // 0.50 ft — freeway/rural edge lines (UDOT DM 10.5 / typical)
  wide8in: 8 / 12, // 0.667 ft — channelizing, gore, turn-bay, bike separation
  express10in: 10 / 12, // 0.833 ft — UDOT DM 10.5 Express Lane double solid white & dotted access
  expressBufferFt: 4.0, // 4 ft outside-to-outside UDOT DM 10.5 Express Lane separation buffer
  doubleGap4in: 4 / 12, // gap between double yellow or double white lines
  doubleWhiteGap6in: 6 / 12, // gap for standard double white channelizing lines
  stopBar12in: 1.0, // 12 in solid white stop line at marked crosswalks (UDOT DM 9.2 Note F / DM 9.3)
  stopBar24in: 2.0, // 24 in solid white stop line at school crossings & unmarked intersections
  crosswalkBar24in: 2.0, // 24 in UDOT DM 9.3 Special Emphasis longitudinal bar
  crosswalkGap24in: 2.0, // 24 in spacing
  crosswalkBorder12in: 1.0, // 12 in UDOT DM 9.3 transverse crosswalk border lines
  crosswalkWidthFt: 10.0, // UDOT 10 ft crosswalk width
  stopBarSetbackFt: 4.0, // 4 ft advance setback from crosswalk (UDOT DM 9.3)
  bikeWidthFt: 6.0, // 6 ft standard UDOT DM 4.7 Table 1 bike lane width
  curbGutterPanFt: 2.5, // UDOT Type A/B 2'-6" curb & gutter
  dwsDepthFt: 2.0, // 24 in detectable warning surface pad depth
  railGaugeFt: 4.708, // 4 ft 8.5 in standard gauge (UTA TRAX)
  dynamicEnvelopeHalfFt: 5.5, // LRT dynamic clearance envelope half-width from CL
  laneDashLen: 10.0, // MUTCD broken lane line: 10' dash
  laneDashGap: 30.0, // MUTCD broken lane line: 30' gap
  dottedLen: 3.0, // MUTCD dotted extension / lane drop: 3' dash
  dottedGap: 9.0, // MUTCD dotted extension / lane drop: 9' gap
  expressAccessLen: 3.0, // UDOT Express Lane dotted access: 3' dash
  expressAccessGap: 12.0, // 12' gap (visually distinct)
  bikeConflictLen: 2.5, // green conflict zone dashes
  bikeConflictGap: 2.5,
  busConflictLen: 3.0, // red bus turn conflict dashes
  busConflictGap: 3.0,
} as const;

export const UDOT_COLORS = {
  // Clean flat vector palette (matching NACTO/CAD ref photo 2)
  vectorBg: '#FFFFFF',
  vectorAsphalt: '#A6A8AB',
  vectorAsphaltDark: '#8F9296',
  vectorShoulder: '#96989B',
  vectorSidewalk: '#D9DBDD',
  vectorParkStrip: '#C7CEBC',
  vectorMedianRaised: '#CFCFCF',
  vectorGrass: '#9BB782',
  vectorApron: '#B79C8B',
  vectorCurb: '#777B80',

  // Textured realistic palette fallbacks (matching ref photo 1)
  texturedGrass: '#6E8F4E',
  texturedAsphalt: '#7D8084',
  texturedShoulder: '#6F7276',
  texturedSidewalk: '#CACCCA',
  texturedMedianRaised: '#BDBFB9',
  texturedApron: '#9F6A52',
  texturedCurb: '#9EA19E',

  // MUTCD / UDOT Pavement Colors
  white: '#FFFFFF',
  yellow: '#F2B705',
  dwsYellow: '#F5C400',
  dwsYellowDark: '#B88D00',
  dwsCharcoal: '#3D4249',
  dwsCharcoalDark: '#23272D',
  bikeGreen: '#4EA84E',
  bikeGreenVector: '#88C440',
  busRed: '#B83430',
  busRedVector: '#C7403B',
  railBallast: '#B9B5AC',
  railSteel: '#474C54',
  railEnvelope: '#F2A900',
  workZoneOrange: '#F06A1A',
  inkDark: '#1A2230',
  inkMuted: '#5A6475',
  barrierConcrete: '#D2D4D6',
  barrierShadow: '#8B9097',
} as const;

export interface SheetWorldMetrics {
  inchesPerFoot: number;
  feetPerInch: number;
  sheetWidthFt: number;
  sheetHeightFt: number;
  engineeringScaleLabel: string; // e.g., 1" = 4.8'
}

export function getSheetWorldMetrics(sheet: Pick<SheetSettings, 'widthIn' | 'heightIn' | 'printedLaneWidthIn'>): SheetWorldMetrics {
  const safeLaneIn = Math.max(0.4, Math.min(8, sheet.printedLaneWidthIn || 2.5));
  const safeW = Math.max(8, sheet.widthIn || 72);
  const safeH = Math.max(6, sheet.heightIn || 24);
  const inchesPerFoot = safeLaneIn / 12;
  const feetPerInch = 12 / safeLaneIn;
  const sheetWidthFt = safeW / inchesPerFoot;
  const sheetHeightFt = safeH / inchesPerFoot;
  return {
    inchesPerFoot,
    feetPerInch,
    sheetWidthFt,
    sheetHeightFt,
    engineeringScaleLabel: `1" = ${feetPerInch.toFixed(feetPerInch >= 10 ? 0 : 1)}'`,
  };
}

export interface ExitRampMeta {
  id: ExitRampType;
  label: string;
  shortLabel: string;
  citation: string;
  description: string;
  defaultLanes: 1 | 2;
  defaultSide: 'bottom' | 'top';
  laneDeltaDownstream: number; // negative reduces downstream lanes
  recommendedLengthFt: number;
}

export const EXIT_RAMP_CATALOG: ExitRampMeta[] = [
  {
    id: 'tapered_1lane',
    label: '1-Lane Tapered Exit',
    shortLabel: 'Tapered 1L',
    citation: 'Green Book Fig. 10-70 / MUTCD Fig. 3B-8A',
    description: 'Direct angular diverge from outside lane with triangular neutral gore.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 82,
  },
  {
    id: 'parallel_decel_1lane',
    label: '1-Lane Parallel Decel Lane',
    shortLabel: 'Parallel Decel 1L',
    citation: 'Green Book Fig. 10-71 / MUTCD Fig. 3B-8B',
    description: 'Dotted white extension across taper opening into full parallel deceleration lane.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 108,
  },
  {
    id: 'lane_drop_1lane',
    label: '1-Lane Mandatory Exit (Lane Drop)',
    shortLabel: 'Lane Drop EXIT ONLY',
    citation: 'MUTCD Sec. 3B.05 / Fig. 3B-8C',
    description: 'Outside through lane becomes mandatory EXIT ONLY with 3×9 dotted lane-drop line.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: -1,
    recommendedLengthFt: 98,
  },
  {
    id: 'two_lane_optional',
    label: '2-Lane Exit w/ Optional Lane',
    shortLabel: '2L Optional',
    citation: 'Green Book Fig. 10-75 / MUTCD Fig. 3B-9',
    description: '1 mandatory EXIT ONLY outside lane plus 1 optional through/exit lane.',
    defaultLanes: 2,
    defaultSide: 'bottom',
    laneDeltaDownstream: -1,
    recommendedLengthFt: 112,
  },
  {
    id: 'two_lane_drop',
    label: '2-Lane Full Drop / Major Fork',
    shortLabel: '2L Major Fork',
    citation: 'Green Book Fig. 10-76 / MUTCD Fig. 3B-10',
    description: 'High-volume 2-lane freeway split/major fork exiting with chevron neutral gore.',
    defaultLanes: 2,
    defaultSide: 'bottom',
    laneDeltaDownstream: -2,
    recommendedLengthFt: 108,
  },
  {
    id: 'left_exit',
    label: 'Left-Hand Exit (System / HOV)',
    shortLabel: 'Left-Hand Exit',
    citation: 'Green Book Sec. 10.9.6 / MUTCD Fig. 3B-8',
    description: 'Exit diverging off the inside (median) side for system interchanges or Express Lanes.',
    defaultLanes: 1,
    defaultSide: 'top',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 98,
  },
  {
    id: 'loop_exit',
    label: 'Loop Off-Ramp (Cloverleaf / Parclo)',
    shortLabel: 'Loop Exit',
    citation: 'Green Book Fig. 10-50 / Sec. 10.9.6',
    description: 'Parallel decel lane transitioning into a tight-radius curved loop ramp.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 110,
  },
  {
    id: 'cd_split',
    label: 'Collector-Distributor (C-D) Split',
    shortLabel: 'C-D Road Split',
    citation: 'Green Book Sec. 10.9.2',
    description: 'Barrier-separated 2-lane C-D roadway splitting parallel to mainline freeway.',
    defaultLanes: 2,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 112,
  },
];

export interface EntranceRampMeta {
  id: EntranceRampType;
  label: string;
  shortLabel: string;
  citation: string;
  description: string;
  defaultLanes: 1 | 2;
  defaultSide: 'bottom' | 'top';
  laneDeltaDownstream: number; // positive adds continuous lane downstream
  recommendedLengthFt: number;
}

export const ENTRANCE_RAMP_CATALOG: EntranceRampMeta[] = [
  {
    id: 'tapered_1lane',
    label: '1-Lane Tapered Entrance',
    shortLabel: 'Tapered 1L',
    citation: 'Green Book Fig. 10-72 / MUTCD Fig. 3B-8A',
    description: 'Direct angular merge onto outside mainline lane with painted gore.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 88,
  },
  {
    id: 'parallel_accel_1lane',
    label: '1-Lane Parallel Accel Lane',
    shortLabel: 'Parallel Accel 1L',
    citation: 'Green Book Fig. 10-73 / MUTCD Fig. 3B-8B',
    description: 'Full parallel acceleration lane with dotted white separation and merge taper.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 112,
  },
  {
    id: 'lane_add_1lane',
    label: '1-Lane Lane-Add Entrance',
    shortLabel: 'Lane-Add 1L',
    citation: 'Green Book Sec. 10.9.6 / MUTCD Fig. 3B-8D',
    description: 'Entrance ramp continues permanently downstream as a new outside mainline lane.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: 1,
    recommendedLengthFt: 96,
  },
  {
    id: 'two_lane_tapered_merge',
    label: '2-Lane Tapered Merge Entrance',
    shortLabel: '2L Tapered Merge',
    citation: 'Green Book Fig. 10-77 / MUTCD Fig. 3B-10',
    description: 'Sequential two-lane ramp merging down 2→1 before joining mainline accel lane.',
    defaultLanes: 2,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 116,
  },
  {
    id: 'two_lane_parallel_add',
    label: '2-Lane Parallel w/ One Lane Add',
    shortLabel: '2L + 1 Lane Add',
    citation: 'Green Book Fig. 10-78 / MUTCD Fig. 3B-10',
    description: 'Outer ramp lane adds permanently to mainline while inner lane merges via taper.',
    defaultLanes: 2,
    defaultSide: 'bottom',
    laneDeltaDownstream: 1,
    recommendedLengthFt: 116,
  },
  {
    id: 'left_hov_slip',
    label: 'Left-Hand / HOV Express Slip Ramp',
    shortLabel: 'HOV Slip Ramp',
    citation: 'UDOT DM 10.5 / MUTCD Ch. 3D',
    description: 'Direct-access inside slip ramp merging directly into the I-15 Express Lane.',
    defaultLanes: 1,
    defaultSide: 'top',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 100,
  },
  {
    id: 'loop_entrance',
    label: 'Loop On-Ramp (Cloverleaf / Parclo)',
    shortLabel: 'Loop On-Ramp',
    citation: 'Green Book Fig. 10-50 / Sec. 10.9.6',
    description: 'Curved loop ramp entering onto a parallel acceleration lane.',
    defaultLanes: 1,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 110,
  },
  {
    id: 'metered_hov_bypass',
    label: 'UDOT Metered On-Ramp w/ HOV Bypass',
    shortLabel: 'Metered + HOV',
    citation: 'UDOT Ramp Metering Standard / MUTCD Sec. 4I.02',
    description: '2-lane metered queue storage with stop bars, signal line, and diamond HOV bypass lane.',
    defaultLanes: 2,
    defaultSide: 'bottom',
    laneDeltaDownstream: 0,
    recommendedLengthFt: 116,
  },
];

export function getExitRampMeta(id: ExitRampType): ExitRampMeta {
  return EXIT_RAMP_CATALOG.find((m) => m.id === id) ?? EXIT_RAMP_CATALOG[0];
}

export function getEntranceRampMeta(id: EntranceRampType): EntranceRampMeta {
  return ENTRANCE_RAMP_CATALOG.find((m) => m.id === id) ?? ENTRANCE_RAMP_CATALOG[0];
}

export interface TtcMetrics {
  speedLimitMph: number;
  laneWidthFt: number;
  mergingTaperFt: number; // L
  shiftingTaperFt: number; // L/2
  shoulderTaperFt: number; // L/3
  downstreamTaperFt: number; // 50-100 ft per lane
  signA: number; // ft (MUTCD Table 6C-1)
  signB: number;
  signC: number;
  bufferSpaceFt: number; // stopping sight distance (MUTCD Table 6C-2, extended to 80 mph Utah I-15)
  taperConeSpacingFt: number; // max spacing in taper = speed in ft
  tangentConeSpacingFt: number; // max spacing in tangent = 2 * speed in ft
  formulaUsed: string;
  udotNotes: string[];
}

// MUTCD Table 6C-2 / AASHTO Stopping Sight Distance (extended for 75-80 mph Utah rural interstates)
const BUFFER_SPACE_BY_SPEED: Record<number, number> = {
  20: 115,
  25: 155,
  30: 200,
  35: 250,
  40: 305,
  45: 360,
  50: 425,
  55: 495,
  60: 570,
  65: 645,
  70: 730,
  75: 820,
  80: 910,
};

export function computeTtcMetrics(
  speedLimitMph: number,
  laneWidthFt: number,
  roadClass: RoadClass,
): TtcMetrics {
  const s = Math.max(20, Math.min(80, Math.round(speedLimitMph / 5) * 5));
  const w = Math.max(8, laneWidthFt || 12);
  const mergingRaw = s <= 40 ? (w * s * s) / 60 : w * s;
  const mergingTaperFt = Math.ceil(mergingRaw / 5) * 5;
  const shiftingTaperFt = Math.ceil(mergingRaw / 2 / 5) * 5;
  const shoulderTaperFt = Math.ceil(mergingRaw / 3 / 5) * 5;

  let signA = 100;
  let signB = 100;
  let signC = 100;
  if (roadClass === 'freeway') {
    signA = 1000;
    signB = 1500;
    signC = 2640;
  } else if (roadClass === 'rural' || s >= 50) {
    signA = 500;
    signB = 500;
    signC = 500;
  } else if (s >= 40) {
    signA = 350;
    signB = 350;
    signC = 350;
  } else {
    signA = 100;
    signB = 100;
    signC = 100;
  }

  const bufferSpaceFt = BUFFER_SPACE_BY_SPEED[s] ?? Math.round(s * s * 0.14);
  const udotNotes: string[] = [];
  if (roadClass === 'freeway') {
    udotNotes.push('UDOT TC Series: Coordinate I-15 / freeway closures 48 hrs ahead; preserve 8" Express Lane double-white buffer.');
    if (s >= 75) {
      udotNotes.push(`Utah ${s} mph corridor: verify extended stopping-sight buffer (${bufferSpaceFt} ft) & PCMS advance warning.`);
    }
  } else if (roadClass === 'urban') {
    udotNotes.push('Utah MUTCD Part 6 & UDOT Spec 01554: Maintain PROWAG 4 ft min. TPAR with continuous DWS detection.');
    udotNotes.push('UTA Transit: Keep bus lanes min. 11 ft wide and clear TRAX LRT dynamic envelope (±5.5 ft from track CL).');
  } else {
    udotNotes.push('Rural Highway: Use centerline/shoulder rumble strip caution & flagger station illumination for night work.');
  }

  return {
    speedLimitMph: s,
    laneWidthFt: w,
    mergingTaperFt,
    shiftingTaperFt,
    shoulderTaperFt,
    downstreamTaperFt: 100,
    signA,
    signB,
    signC,
    bufferSpaceFt,
    taperConeSpacingFt: s,
    tangentConeSpacingFt: s * 2,
    formulaUsed: s <= 40 ? 'L = WS² / 60 (≤40 mph)' : 'L = WS (≥45 mph)',
    udotNotes,
  };
}

export interface CrosswalkStyleMeta {
  id: CrosswalkStyle;
  label: string;
  shortLabel: string;
  citation: string;
}

export const CROSSWALK_STYLE_CATALOG: CrosswalkStyleMeta[] = [
  {
    id: 'continental',
    label: 'Continental (High-Visibility Bars)',
    shortLabel: 'Continental',
    citation: 'MUTCD 11th Ed. Fig. 3C-1',
  },
  {
    id: 'ladder',
    label: 'Ladder / UDOT Special Emphasis',
    shortLabel: 'Ladder (UDOT)',
    citation: 'UDOT DM 9.3 / MUTCD Fig. 3C-1',
  },
  {
    id: 'parallel',
    label: 'Standard Parallel Lines (12")',
    shortLabel: 'Parallel',
    citation: 'MUTCD 11th Ed. Sec. 3C.03',
  },
  {
    id: 'zebra',
    label: 'Diagonal Zebra (45° Bars)',
    shortLabel: 'Diagonal Zebra',
    citation: 'MUTCD 11th Ed. Fig. 3C-1',
  },
  {
    id: 'bar_pairs',
    label: 'Bar Pairs (High-Vis Wheel-Path Clear)',
    shortLabel: 'Bar Pairs',
    citation: 'MUTCD 11th Ed. Fig. 3C-1',
  },
  {
    id: 'utah_school',
    label: 'Utah School Crossing (Fluorescent YG)',
    shortLabel: 'Utah School',
    citation: 'Utah MUTCD Part 7',
  },
  {
    id: 'raised_table',
    label: 'Raised Crosswalk / Speed Table',
    shortLabel: 'Raised Table',
    citation: 'MUTCD Fig. 3B-30 / NACTO',
  },
  {
    id: 'brick_aesthetic',
    label: 'Stamped Brick / Paver (12" Borders)',
    shortLabel: 'Brick / Paver',
    citation: 'MUTCD Sec. 3C.03 Aesthetic',
  },
  {
    id: 'bike_crossbike',
    label: 'Pedestrian + Green Bike Crossbike',
    shortLabel: 'Ped + Crossbike',
    citation: 'MUTCD 11th Ed. Sec. 3H.06 / NACTO',
  },
];

export const UDOT_CHECKLIST = [
  'Utah MUTCD (Rule R920-1) + FHWA 11th Ed.: 24" continental crosswalk bars spaced 24", 10 ft wide.',
  'Stop bar: 24" solid white placed 4 ft in advance of crosswalk.',
  'UDOT I-15 Express Lanes (DM 10.5): 8" double solid white separation; 8" single dotted white access zones over interchanges.',
  'UDOT Pedestrian Access Ramp Manual / PROWAG: 24" deep full-width truncated-dome DWS (Safety Yellow or Charcoal).',
  'UDOT R930-6 Driveways: Continuous ADA concrete sidewalk crossing + dashed green bike / red bus conflict markings.',
  'UDOT ST-7 Rail / UTA TRAX: 4\'-8.5" standard gauge with dynamic clearance envelope hatching.',
  'Utah MUTCD Part 7: School crosswalks use fluorescent yellow-green signing & optional high-vis bars.',
  'UDOT Spec 01554 / TC Series: Max taper cone spacing = speed (ft); tangent = 2× speed (ft).',
];

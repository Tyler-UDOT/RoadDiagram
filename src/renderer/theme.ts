import { UDOT_COLORS } from '../standards/udotMutcd';
import type { VisualStyle } from '../types/road';

export interface RenderPalette {
  style: VisualStyle;
  isTextured: boolean;
  isEngineering: boolean;
  bg: string;
  asphalt: string;
  asphaltSolid: string;
  shoulder: string;
  shoulderSolid: string;
  sidewalk: string;
  sidewalkSolid: string;
  curb: string;
  curbLine: string;
  parkStrip: string;
  grass: string;
  grassSolid: string;
  medianRaised: string;
  apron: string;
  apronSolid: string;
  water: string;
  waterSolid: string;
  rock: string;
  rockSolid: string;
  gravel: string;
  gravelSolid: string;
  bikeGreen: string;
  busRed: string;
  white: string;
  yellow: string;
  trail: string;
  jointStroke: string;
}

export function getRenderPalette(style: VisualStyle): RenderPalette {
  if (style === 'engineering') {
    // High-contrast Civil CAD / OpenRoads Plan Sheet palette (white paper, crisp ink linework)
    return {
      style,
      isTextured: false,
      isEngineering: true,
      bg: '#FFFFFF',
      asphalt: '#F8FAFC',
      asphaltSolid: '#F8FAFC',
      shoulder: '#F1F5F9',
      shoulderSolid: '#F1F5F9',
      sidewalk: '#FFFFFF',
      sidewalkSolid: '#FFFFFF',
      curb: '#E2E8F0',
      curbLine: '#0F172A',
      parkStrip: '#ECFDF5',
      grass: '#FFFFFF',
      grassSolid: '#FFFFFF',
      medianRaised: '#E2E8F0',
      apron: '#E2E8F0',
      apronSolid: '#E2E8F0',
      water: '#E0F2FE',
      waterSolid: '#E0F2FE',
      rock: '#F1F5F9',
      rockSolid: '#F1F5F9',
      gravel: '#F8FAFC',
      gravelSolid: '#F8FAFC',
      bikeGreen: '#BBF7D0',
      busRed: '#FECACA',
      white: '#0F172A', // CAD black ink for lane markings on white sheet
      yellow: '#B45309', // High-contrast amber-ochre for centerlines on white sheet
      trail: '#E2E8F0',
      jointStroke: 'rgba(15, 23, 42, 0.25)',
    };
  }
  const isTextured = style === 'textured';
  if (isTextured) {
    return {
      style,
      isTextured: true,
      isEngineering: false,
      bg: 'url(#pat-grass)',
      asphalt: 'url(#pat-asphalt)',
      asphaltSolid: UDOT_COLORS.texturedAsphalt,
      shoulder: 'url(#pat-asphalt-dark)',
      shoulderSolid: UDOT_COLORS.texturedShoulder,
      sidewalk: 'url(#pat-concrete)',
      sidewalkSolid: UDOT_COLORS.texturedSidewalk,
      curb: '#B9BCBA',
      curbLine: '#7E8280',
      parkStrip: 'url(#pat-grass)',
      grass: 'url(#pat-grass)',
      grassSolid: UDOT_COLORS.texturedGrass,
      medianRaised: 'url(#pat-concrete)',
      apron: 'url(#pat-apron)',
      apronSolid: UDOT_COLORS.texturedApron,
      water: 'url(#pat-water)',
      waterSolid: '#4B8BB5',
      rock: 'url(#pat-rock)',
      rockSolid: '#9D8370',
      gravel: 'url(#pat-gravel)',
      gravelSolid: '#B9AEA0',
      bikeGreen: '#4EA84E',
      busRed: '#B53530',
      white: '#FAFAFA',
      yellow: '#F2B705',
      trail: '#65696E',
      jointStroke: 'rgba(90, 95, 92, 0.34)',
    };
  }
  return {
    style,
    isTextured: false,
    isEngineering: false,
    bg: UDOT_COLORS.vectorBg,
    asphalt: UDOT_COLORS.vectorAsphalt,
    asphaltSolid: UDOT_COLORS.vectorAsphalt,
    shoulder: UDOT_COLORS.vectorShoulder,
    shoulderSolid: UDOT_COLORS.vectorShoulder,
    sidewalk: UDOT_COLORS.vectorSidewalk,
    sidewalkSolid: UDOT_COLORS.vectorSidewalk,
    curb: '#C9CCD0',
    curbLine: '#75797F',
    parkStrip: UDOT_COLORS.vectorParkStrip,
    grass: UDOT_COLORS.vectorGrass,
    grassSolid: UDOT_COLORS.vectorGrass,
    medianRaised: UDOT_COLORS.vectorMedianRaised,
    apron: UDOT_COLORS.vectorApron,
    apronSolid: UDOT_COLORS.vectorApron,
    water: '#7CC0E2',
    waterSolid: '#7CC0E2',
    rock: '#C2AA96',
    rockSolid: '#C2AA96',
    gravel: '#CEC6B8',
    gravelSolid: '#CEC6B8',
    bikeGreen: UDOT_COLORS.bikeGreenVector,
    busRed: UDOT_COLORS.busRedVector,
    white: '#FFFFFF',
    yellow: '#F2B705',
    trail: '#85888C',
    jointStroke: 'rgba(110, 115, 122, 0.25)',
  };
}

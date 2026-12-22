import { UDOT_COLORS } from '../standards/udotMutcd';
import type { VisualStyle } from '../types/road';

export interface RenderPalette {
  style: VisualStyle;
  isTextured: boolean;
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
  const isTextured = style === 'textured';
  if (isTextured) {
    return {
      style,
      isTextured: true,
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

import type { ReactNode } from 'react';
import type { DwsColor, ScaleMode, StandardsProfile } from '../types/road';

export interface LayerBuckets {
  landscape: ReactNode[];
  asphalt: ReactNode[];
  curbs: ReactNode[];
  ramps: ReactNode[];
  colored: ReactNode[];
  markings: ReactNode[];
  rail: ReactNode[];
  annotations: ReactNode[];
}

export function createEmptyBuckets(): LayerBuckets {
  return {
    landscape: [],
    asphalt: [],
    curbs: [],
    ramps: [],
    colored: [],
    markings: [],
    rail: [],
    annotations: [],
  };
}

export interface RenderContext {
  standardsProfile: StandardsProfile;
  defaultDwsColor: DwsColor;
  scaleMode: ScaleMode;
  showBreakIndicators: boolean;
  showRealDistanceCallouts: boolean;
  forExport: boolean;
}

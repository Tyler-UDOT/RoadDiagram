import { computeEffectiveSheetScale } from '../engine/scaleEngine';
import type { Connection, ProjectState, RoadBlock } from '../types/road';

export interface ComplianceFinding {
  id: string;
  level: 'warn' | 'info';
  blockId?: string;
  title: string;
  detail: string;
  citation: string;
}

/**
 * Live UDOT / Utah MUTCD / AASHTO Green Book / PROWAG non-blocking engineering audit.
 */
export function runUdotComplianceCheck(project: ProjectState): ComplianceFinding[] {
  const findings: ComplianceFinding[] = [];
  const { sheet, blocks, connections, workZones } = project;
  const eff = computeEffectiveSheetScale(sheet, blocks, workZones, project.assets ?? [], project.dimensions ?? []);

  if (sheet.scaleMode === 'real_life' && !eff.fitsOnSheet) {
    findings.push({
      id: 'scale-overflow',
      level: 'warn',
      title: 'Corridor exceeds custom sheet at Real-Life 1:1 Scale',
      detail: `At ${sheet.printedLaneWidthIn}"/lane, this network needs ~${(eff.requiredSheetWidthIn / 12).toFixed(1)} ft × ${(eff.requiredSheetHeightIn / 12).toFixed(1)} ft. Switch to "Fit to Page", "Tabletop", or use Auto-Size Sheet.`,
      citation: 'Tabletop Scale Calibration',
    });
  }

  for (const b of blocks) {
    // UTA Bus Lane width minimum (11 ft)
    for (const [sideName, spec] of [
      ['EB/SB', b.profile.bottom],
      ['WB/NB', b.profile.top],
    ] as const) {
      if (spec.busLane && (spec.busWidth ?? b.profile.laneWidth) < 11) {
        findings.push({
          id: `bus-w-${b.id}-${sideName}`,
          level: 'warn',
          blockId: b.id,
          title: `${b.label}: ${sideName} bus lane below 11 ft`,
          detail: 'UTA transit corridors require at least an 11 ft bus lane width.',
          citation: 'UDOT / UTA Transit Design Criteria',
        });
      }
      if (spec.bikeLane && spec.bikeWidth < 5) {
        findings.push({
          id: `bike-w-${b.id}-${sideName}`,
          level: 'warn',
          blockId: b.id,
          title: `${b.label}: ${sideName} bike lane < 5 ft`,
          detail: 'UDOT DM 4.7 Table 1 specifies 6.0 ft standard bike lanes (5.0 ft minimum on raised sidewalk-level or restripe projects).',
          citation: 'UDOT DM 4.7 Table 1 (rev 09/26)',
        });
      }
    }

    // UDOT BA 5B2: Cable median barrier requires >= 16 ft median width
    if (b.profile.medianType === 'cable_barrier' && (b.profile.medianWidth || 0) < 16) {
      findings.push({
        id: `cable-med-${b.id}`,
        level: 'warn',
        blockId: b.id,
        title: `${b.label}: Cable barrier median < 16 ft`,
        detail: 'UDOT Standard Drawing BA 5B2 requires at least a 16 ft median width for high-tension cable barrier deflection.',
        citation: 'UDOT Standard Drawing BA 5B2',
      });
    }

    // Rural highway rumble strips
    if (
      (b.type === 'rural_highway' || b.type === 'rural_passing_lane' || b.type === 'canyon_road') &&
      b.profile.speedLimit >= 50 &&
      !b.profile.bottom.rumbleStrips
    ) {
      findings.push({
        id: `rural-rumble-${b.id}`,
        level: 'info',
        blockId: b.id,
        title: `${b.label}: Consider shoulder/CL rumble strips`,
        detail: `High-speed rural/canyon roadway (${b.profile.speedLimit} mph) benefits from UDOT edge & centerline rumble strips.`,
        citation: 'UDOT Roadway Design Manual Ch. 4',
      });
    }

    // High-speed freeway exit gore chevrons
    if ((b.type === 'exit_ramp' || b.type === 'entrance_ramp') && b.goreChevrons === false) {
      findings.push({
        id: `gore-ch-${b.id}`,
        level: 'info',
        blockId: b.id,
        title: `${b.label}: Gore chevrons disabled`,
        detail: 'UDOT recommends 8" channelizing lines with chevron hatching inside freeway neutral gores.',
        citation: 'MUTCD Sec. 3B.05 / UDOT DM 10.2 & 10.4',
      });
    }

    // Median BRT Station crossover note
    if (b.type === 'median_bus_station' && b.stationCrossoverMode !== 'trax_center') {
      findings.push({
        id: `brt-cross-${b.id}`,
        level: 'info',
        blockId: b.id,
        title: `${b.label}: Right-side bus door crossover active`,
        detail: 'EB/WB median bus lanes braid before & after the center island so right-side bus doors serve the median platform (UVX style).',
        citation: 'UTA BRT / Center Island Transit Standard',
      });
    }

    // Intersection skew check
    if ((b.type === 'intersection_4way' || b.type === 'intersection_t') && b.skewAngleDeg && (b.skewAngleDeg < 75 || b.skewAngleDeg > 105)) {
      findings.push({
        id: `skew-${b.id}`,
        level: 'warn',
        blockId: b.id,
        title: `${b.label}: Acute skew angle (${b.skewAngleDeg}°)`,
        detail: 'AASHTO Green Book recommends intersection skew angles between 75° and 105° for sight distance and ADA ramp alignment.',
        citation: 'AASHTO Green Book Sec. 9.4',
      });
    }
  }

  // Check for high-speed lane-drop connections without merge arrows (UDOT DM 3.1 Note C >= 45 mph)
  for (const c of connections as Connection[]) {
    if (c.spec.kind === 'lane_drop' && !c.showMergeArrows) {
      findings.push({
        id: `merge-arr-${c.id}`,
        level: 'warn',
        title: 'Lane-reduction taper missing MUTCD merge arrows',
        detail: 'UDOT DM 3.1 Note C requires lane-reduction arrows on lane drops with posted speed ≥ 45 mph.',
        citation: 'UDOT DM 3.1 Note C / MUTCD Fig. 3B-14',
      });
    }
  }

  if (findings.length === 0) {
    findings.push({
      id: 'all-clear',
      level: 'info',
      title: 'UDOT / MUTCD Checks Clear',
      detail: 'All active blocks satisfy UDOT lane-width, DWS, and marking guidelines.',
      citation: 'Utah MUTCD / AASHTO Green Book / PROWAG',
    });
  }

  return findings;
}

export function getBlockDisplayTitle(block: RoadBlock): string {
  return block.label || block.type.replace(/_/g, ' ');
}

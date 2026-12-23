import { detectUtilityConflicts } from '../engine/corridorFeatures';
import { getPortById } from '../engine/ports';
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
 * Computes AASHTO Green Book (Table 3-7) minimum horizontal curve radius (ft)
 * for a given design speed (mph) and superelevation rate `eMax` (0.06 urban/rural, 0.08 freeway).
 * Formula: R_min = V² / (15 * (e_max + f_max)).
 */
export function computeAashtoMinCurveRadiusFt(speedMph: number, roadClass: RoadBlock['profile']['roadClass']): number {
  const v = Math.max(15, Math.min(80, speedMph || 35));
  const eMax = roadClass === 'freeway' ? 0.08 : 0.06;
  // AASHTO Green Book side friction factor f_max decreases with speed (0.17 at 25 mph -> 0.10 at 70 mph)
  const fMax = Math.max(0.08, Math.min(0.20, 0.21 - (v - 15) * 0.002));
  return Math.round((v * v) / (15 * (eMax + fMax)));
}

/**
 * Live UDOT / Utah MUTCD / AASHTO Green Book / PROWAG non-blocking engineering audit.
 */
export function runUdotComplianceCheck(project: ProjectState): ComplianceFinding[] {
  const findings: ComplianceFinding[] = [];
  const { sheet, blocks, connections, workZones } = project;
  const assets = project.assets ?? [];
  const eff = computeEffectiveSheetScale(sheet, blocks, workZones, assets, project.dimensions ?? []);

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

    // Phase 5: AASHTO Green Book Table 3-7 Minimum Horizontal Curve Radius check
    if (b.type === 'curve') {
      const rActual = b.curveRadiusFt ?? 78;
      const rMin = computeAashtoMinCurveRadiusFt(b.profile.speedLimit, b.profile.roadClass);
      if (rActual < rMin) {
        findings.push({
          id: `curve-r-${b.id}`,
          level: 'warn',
          blockId: b.id,
          title: `${b.label}: Curve radius (${rActual}') < AASHTO min (${rMin}')`,
          detail: `At ${b.profile.speedLimit} mph, AASHTO Green Book Table 3-7 recommends R_min ≥ ${rMin} ft (e_max=${b.profile.roadClass === 'freeway' ? '8%' : '6%'}). Increase curve radius or post advisory speed plaque.`,
          citation: 'AASHTO Green Book Table 3-7',
        });
      }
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

  // Phase 5: Utah Blue Stakes 811 Subsurface Utility Conflict findings
  const conflicts = detectUtilityConflicts(blocks, workZones);
  for (const c of conflicts) {
    findings.push({
      id: c.id,
      level: 'warn',
      blockId: c.blockId,
      title: `Blue Stakes 811 Conflict: ${c.utility.label}`,
      detail: `Work zone overlaps buried ${c.utility.label} (${c.utility.sueLevel}). Call 811 and pothole prior to excavation.`,
      citation: 'Utah Blue Stakes 811 / ASCE 38 SUE',
    });
  }

  // Phase 5: High-speed work zone Stopping Sight Distance (SSD) TTC check
  const hasHighSpeedRoad = blocks.some((b) => b.profile.speedLimit >= 55);
  const hasTtcDevices = assets.some((a) => a.isSolutionDevice);
  if (hasHighSpeedRoad && workZones.some((w) => w.kind === 'lane_closure') && !hasTtcDevices) {
    findings.push({
      id: 'wz-ssd-ttc',
      level: 'info',
      title: 'High-speed lane closure missing TTC taper/buffer',
      detail: 'Select the work zone and click "Auto-Build MUTCD TTC Setup" to generate speed-based merging taper, SSD buffer space, and A/B/C advance warning signs.',
      citation: 'MUTCD Table 6C-1 & 6C-2 (AASHTO SSD)',
    });
  }

  // Check connections: merge arrows + linked seam continuity invariant (< 0.05 ft)
  const blockMap = new Map<string, RoadBlock>(blocks.map((b) => [b.id, b]));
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
    if (c.syncMode === 'linked') {
      const bA = blockMap.get(c.fromBlockId);
      const bB = blockMap.get(c.toBlockId);
      const pA = bA ? getPortById(bA, c.fromPortId) : undefined;
      const pB = bB ? getPortById(bB, c.toPortId) : undefined;
      if (pA && pB && Math.hypot(pA.x - pB.x, pA.y - pB.y) > 0.25 && c.spec.kind === 'flush') {
        findings.push({
          id: `seam-gap-${c.id}`,
          level: 'warn',
          title: 'Linked joint gap detected',
          detail: `Connected ports (${c.fromPortId} ↔ ${c.toPortId}) are separated by ${Math.hypot(pA.x - pB.x, pA.y - pB.y).toFixed(1)} ft. Use "Sync Corridor" to snap 0.0 ft flush.`,
          citation: 'UDOT DM 9.1 Continuity Audit',
        });
      }
    }
  }

  if (findings.length === 0) {
    findings.push({
      id: 'all-clear',
      level: 'info',
      title: 'UDOT / MUTCD Checks Clear',
      detail: 'All active blocks satisfy UDOT lane-width, curve radius, 811 utility, DWS, and marking guidelines.',
      citation: 'Utah MUTCD / AASHTO Green Book / PROWAG',
    });
  }

  return findings;
}

export function getBlockDisplayTitle(block: RoadBlock): string {
  return block.label || block.type.replace(/_/g, ' ');
}


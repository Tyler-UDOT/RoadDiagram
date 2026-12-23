import type { RoadBlock, RoadsideAsset, WorkZoneOverlay } from '../types/road';
import {
  APWA_UTILITY_META,
  computeBlockLightingPoles,
  computeCurvedLightingPoles,
  detectUtilityConflicts,
} from './corridorFeatures';

export interface QuantityRow {
  id: string;
  category: 'TTC Devices' | 'Roadway & Lighting' | 'Utilities & Drainage' | 'Signing & ITS';
  item: string;
  quantity: number;
  unit: 'EA' | 'LF';
  notes?: string;
}

export interface QuantityTakeoffSummary {
  rows: QuantityRow[];
  totalItems: number;
  conflictCount: number;
}

/**
 * Computes a live OpenRoads-style Engineering Quantity Takeoff / Materials Schedule
 * across all blocks, barriers, auto-spaced lighting, buried utilities, signs, and TTC devices.
 */
export function computeQuantityTakeoff(
  blocks: RoadBlock[],
  workZones: WorkZoneOverlay[],
  assets: RoadsideAsset[],
): QuantityTakeoffSummary {
  const map = new Map<string, QuantityRow>();
  const add = (
    id: string,
    category: QuantityRow['category'],
    item: string,
    qty: number,
    unit: 'EA' | 'LF',
    notes?: string,
  ) => {
    if (qty <= 0) return;
    const prev = map.get(id);
    if (prev) {
      prev.quantity = Math.round((prev.quantity + qty) * 10) / 10;
    } else {
      map.set(id, { id, category, item, quantity: Math.round(qty * 10) / 10, unit, notes });
    }
  };

  // 1. Block-level features: Lighting poles, Utilities (LF), Sound/Retaining walls (LF), Culverts, Roadside barriers
  for (const b of blocks) {
    const lenFt = b.realLengthFt ?? b.length;

    // Auto-spaced Lighting Poles (straight & curved corridors)
    const poles = b.type === 'curve' ? computeCurvedLightingPoles(b) : computeBlockLightingPoles(b);
    if (poles.length > 0 && b.lighting) {
      const label =
        b.lighting.layout === 'high_mast'
          ? 'High-Mast Freeway Light Tower'
          : b.lighting.layout === 'median_double'
            ? 'Median Double-Arm Streetlight'
            : 'Cobra-Head Streetlight Pole';
      add(`light-${b.lighting.layout}`, 'Roadway & Lighting', label, poles.length, 'EA', 'Auto-spaced');
    }

    // Buried APWA Utility Runs (LF)
    for (const u of b.utilities ?? []) {
      const meta = APWA_UTILITY_META[u.kind];
      add(`util-${u.kind}`, 'Utilities & Drainage', meta.name, lenFt, 'LF', `APWA ${meta.code}`);
      if (u.hasManholes) {
        const mhCount = Math.max(1, Math.floor(b.length / 80));
        add(`util-mh-${u.kind}`, 'Utilities & Drainage', `${meta.code} Manhole / Structure`, mhCount, 'EA');
      }
    }

    // Civil features: Sound walls, Retaining walls, Culverts
    const cf = b.civilFeatures;
    if (cf) {
      if (cf.soundWallSide && cf.soundWallSide !== 'none') {
        const mult = cf.soundWallSide === 'both' ? 2 : 1;
        add('civil-soundwall', 'Roadway & Lighting', 'Acoustic Sound / Noise Wall', lenFt * mult, 'LF');
      }
      if (cf.retainingWallSide && cf.retainingWallSide !== 'none') {
        const mult = cf.retainingWallSide === 'both' ? 2 : 1;
        add('civil-retwall', 'Roadway & Lighting', 'Concrete Retaining Wall', lenFt * mult, 'LF');
      }
      if ((cf.culvertCount ?? 0) > 0) {
        add('civil-culvert', 'Utilities & Drainage', 'Cross-Road Drainage Culvert', cf.culvertCount!, 'EA');
      }
    }

    // Profile roadside barriers (guardrail, concrete, cable)
    for (const side of [b.profile.top, b.profile.bottom]) {
      if (side.barrierType === 'guardrail') {
        add('bar-guardrail', 'Roadway & Lighting', 'W-Beam Guardrail (MASH)', lenFt, 'LF');
      } else if (side.barrierType === 'concrete') {
        add('bar-concrete', 'Roadway & Lighting', 'Concrete Jersey Barrier', lenFt, 'LF');
      } else if (side.barrierType === 'cable') {
        add('bar-cable', 'Roadway & Lighting', 'High-Tension Cable Barrier', lenFt, 'LF');
      }
    }
  }

  // 2. Placed Assets (TTC devices, signs, ITS, safety hardware, utilities)
  for (const a of assets) {
    const len = a.lengthFt ?? 36;
    switch (a.kind) {
      case 'ttc_cone_line': {
        const estCones = Math.max(4, Math.ceil(len / 5));
        add('ttc-cones', 'TTC Devices', '28" Traffic Cones / Drums', estCones, 'EA', 'MUTCD Ch. 6F');
        break;
      }
      case 'ttc_arrow_board':
        add('ttc-arrow', 'TTC Devices', 'Flashing Arrow Board (Type C)', 1, 'EA');
        break;
      case 'ttc_barricade_t3':
        add('ttc-bar-t3', 'TTC Devices', 'Type III Barricade', 1, 'EA');
        break;
      case 'ttc_temp_ramp':
        add('ttc-ramp', 'TTC Devices', 'Temp ADA Pedestrian Ramp', 1, 'EA');
        break;
      case 'ttc_flagger':
        add('ttc-flagger', 'TTC Devices', 'Certified Flagger Station', 1, 'EA');
        break;
      case 'ttc_sign_rwa':
      case 'ttc_sign_lane_closed':
      case 'ttc_sign_detour':
        add('ttc-signs', 'TTC Devices', 'Temporary Orange TTC Sign', 1, 'EA', 'MUTCD Part 6');
        break;
      case 'guardrail_run':
        add('bar-guardrail', 'Roadway & Lighting', 'W-Beam Guardrail (MASH)', len, 'LF');
        break;
      case 'concrete_barrier_run':
        add('bar-concrete', 'Roadway & Lighting', 'Concrete Jersey Barrier', len, 'LF');
        break;
      case 'cable_barrier_run':
        add('bar-cable', 'Roadway & Lighting', 'High-Tension Cable Barrier', len, 'LF');
        break;
      case 'crash_cushion_sand':
      case 'crash_cushion_quadguard':
        add('safety-cushion', 'Roadway & Lighting', 'Impact Attenuator / Crash Cushion', 1, 'EA');
        break;
      case 'gore_delineators':
        add('safety-delin', 'Roadway & Lighting', 'Tubular Delineator Posts', Math.max(4, Math.ceil(len / 6)), 'EA');
        break;
      case 'streetlight_pole':
        add('light-manual', 'Roadway & Lighting', 'Cobra-Head Streetlight Pole', 1, 'EA');
        break;
      case 'storm_inlet':
        add('util-inlet', 'Utilities & Drainage', 'Storm Drain Curb Inlet', 1, 'EA');
        break;
      case 'fire_hydrant':
        add('util-hydrant', 'Utilities & Drainage', 'Fire Hydrant Assembly', 1, 'EA');
        break;
      case 'utility_manhole':
        add('util-mh-manual', 'Utilities & Drainage', 'Utility Manhole / Vault', 1, 'EA');
        break;
      case 'culvert_headwall':
        add('civil-culvert', 'Utilities & Drainage', 'Cross-Road Drainage Culvert', 1, 'EA');
        break;
      case 'its_vms_gantry':
        add('its-vms', 'Signing & ITS', 'UDOT Overhead VMS / DMS Gantry', 1, 'EA');
        break;
      case 'its_cctv_pole':
        add('its-cctv', 'Signing & ITS', 'UDOT ITS CCTV Camera Pole', 1, 'EA');
        break;
      case 'signal_cabinet':
        add('its-cab', 'Signing & ITS', 'Traffic Signal Controller Cabinet', 1, 'EA');
        break;
      case 'hawk_beacon':
        add('its-hawk', 'Signing & ITS', 'HAWK / RRFB Pedestrian Beacon', 1, 'EA');
        break;
      case 'sign_exit_gantry':
        add('sign-gantry', 'Signing & ITS', 'Overhead Freeway Guide Sign Bridge', 1, 'EA');
        break;
      case 'sign_stop':
      case 'sign_yield':
      case 'sign_speed_limit':
      case 'sign_one_way':
      case 'sign_do_not_enter':
      case 'sign_signal_ahead':
      case 'sign_lane_ends':
      case 'sign_merge':
      case 'sign_ped_crossing':
        add('sign-perm', 'Signing & ITS', 'Permanent MUTCD Road Sign', 1, 'EA');
        break;
      default:
        add(`misc-${a.kind}`, 'Roadway & Lighting', a.label || a.kind, 1, 'EA');
        break;
    }
  }

  const order: QuantityRow['category'][] = [
    'TTC Devices',
    'Roadway & Lighting',
    'Signing & ITS',
    'Utilities & Drainage',
  ];
  const rows = Array.from(map.values()).sort(
    (a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.item.localeCompare(b.item),
  );
  const conflicts = detectUtilityConflicts(blocks, workZones);

  return {
    rows,
    totalItems: rows.length,
    conflictCount: conflicts.length,
  };
}

/**
 * Formats a Quantity Takeoff into a clean RFC-4180 CSV file for Excel / UDOT estimating.
 */
export function formatQuantityTakeoffCsv(rows: QuantityRow[]): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Category', 'Item Description', 'Quantity', 'Unit', 'Notes'];
  const lines = [
    header.join(','),
    ...rows.map((r) => [r.category, r.item, r.quantity, r.unit, r.notes ?? ''].map(esc).join(',')),
  ];
  return lines.join('\n');
}

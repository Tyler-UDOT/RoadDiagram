import type { MouseEvent as ReactMouseEvent } from 'react';
import { UDOT_COLORS } from '../standards/udotMutcd';
import type { DimensionCallout, RoadsideAsset, RoadsideBarrierType } from '../types/road';

/**
 * Renders a linear roadside safety barrier along [x0..x1] at y.
 * Supports UDOT W-beam guardrail, concrete Jersey barrier, high-tension cable barrier, and tubular delineators.
 */
export function RoadsideBarrierStrip({
  x0,
  x1,
  y,
  type,
  sign = 1,
}: {
  x0: number;
  x1: number;
  y: number;
  type: RoadsideBarrierType;
  sign?: 1 | -1;
}) {
  const len = x1 - x0;
  if (type === 'none' || len <= 1) return null;

  if (type === 'guardrail') {
    const postSpacing = 6.25; // standard 6'-3" W-beam post spacing
    const posts = Math.max(2, Math.floor(len / postSpacing));
    return (
      <g>
        {/* W-beam corrugated galvanized steel rail + shadow */}
        <line x1={x0} y1={y + sign * 0.35} x2={x1} y2={y + sign * 0.35} stroke="rgba(26,34,48,0.32)" strokeWidth={1.15} />
        <line x1={x0} y1={y} x2={x1} y2={y} stroke="#C6CDD4" strokeWidth={0.95} />
        <line x1={x0} y1={y} x2={x1} y2={y} stroke="#7A8490" strokeWidth={0.28} />
        {/* End terminals (MASH ET-Plus / MSKT yellow nose) */}
        <rect x={x0 - 0.6} y={y - 0.85} width={1.8} height={1.7} fill="#F5C400" stroke="#1A2230" strokeWidth={0.18} rx={0.2} />
        <rect x={x1 - 1.2} y={y - 0.85} width={1.8} height={1.7} fill="#F5C400" stroke="#1A2230" strokeWidth={0.18} rx={0.2} />
        {/* Posts */}
        {Array.from({ length: posts }).map((_, i) => {
          const px = x0 + ((i + 0.5) / posts) * len;
          return (
            <rect
              key={i}
              x={px - 0.35}
              y={y + sign * 0.45 - 0.35}
              width={0.7}
              height={0.7}
              fill="#5B616A"
              stroke="#2C313A"
              strokeWidth={0.1}
            />
          );
        })}
      </g>
    );
  }

  if (type === 'concrete') {
    const joints = Math.max(1, Math.floor(len / 12));
    return (
      <g>
        <rect x={x0} y={y - 1.25} width={len} height={2.5} fill={UDOT_COLORS.barrierShadow} rx={0.3} />
        <rect x={x0} y={y - 0.85} width={len} height={1.7} fill={UDOT_COLORS.barrierConcrete} stroke="#646B74" strokeWidth={0.18} rx={0.2} />
        <line x1={x0} y1={y} x2={x1} y2={y} stroke="#8B929B" strokeWidth={0.18} />
        {Array.from({ length: joints }).map((_, i) => (
          <line key={i} x1={x0 + (i + 1) * 12} y1={y - 1.25} x2={x0 + (i + 1) * 12} y2={y + 1.25} stroke="#717780" strokeWidth={0.12} />
        ))}
      </g>
    );
  }

  if (type === 'cable') {
    const posts = Math.max(3, Math.floor(len / 10));
    return (
      <g>
        {/* High-tension 3-strand cable barrier */}
        <line x1={x0} y1={y - 0.45} x2={x1} y2={y - 0.45} stroke="#475569" strokeWidth={0.22} />
        <line x1={x0} y1={y} x2={x1} y2={y} stroke="#CBD5E1" strokeWidth={0.28} />
        <line x1={x0} y1={y + 0.45} x2={x1} y2={y + 0.45} stroke="#475569" strokeWidth={0.22} />
        {Array.from({ length: posts }).map((_, i) => {
          const px = x0 + ((i + 0.5) / posts) * len;
          return <circle key={i} cx={px} cy={y} r={0.42} fill="#334155" stroke="#E2E8F0" strokeWidth={0.14} />;
        })}
      </g>
    );
  }

  // Tubular delineator posts
  const count = Math.max(3, Math.floor(len / 8));
  return (
    <g>
      {Array.from({ length: count }).map((_, i) => {
        const px = x0 + ((i + 0.5) / count) * len;
        return (
          <g key={i}>
            <circle cx={px} cy={y} r={0.85} fill="#F97316" stroke="#1A2230" strokeWidth={0.16} />
            <circle cx={px} cy={y} r={0.42} fill="#FFFFFF" />
          </g>
        );
      })}
    </g>
  );
}

/**
 * Draggable roadside safety hardware, field utility/transit stamps, and Instructor Solution TTC devices.
 */
export function RoadsideAssetItem({
  asset,
  isSelected,
  forExport,
  onMouseDown,
}: {
  asset: RoadsideAsset;
  isSelected: boolean;
  forExport: boolean;
  onMouseDown?: (e: ReactMouseEvent) => void;
}) {
  const len = asset.lengthFt ?? 36;
  const hl = len / 2;

  const renderBody = () => {
    switch (asset.kind) {
      case 'guardrail_run':
        return <RoadsideBarrierStrip x0={-hl} x1={hl} y={0} type="guardrail" />;
      case 'concrete_barrier_run':
        return <RoadsideBarrierStrip x0={-hl} x1={hl} y={0} type="concrete" />;
      case 'cable_barrier_run':
        return <RoadsideBarrierStrip x0={-hl} x1={hl} y={0} type="cable" />;
      case 'gore_delineators':
        return <RoadsideBarrierStrip x0={-hl} x1={hl} y={0} type="delineators" />;

      case 'crash_cushion_sand': {
        // Triangular sand-barrel impact attenuator array (UDOT gore standard)
        const barrels: [number, number][] = [
          [-4.2, 0],
          [-2.0, -1.2],
          [-2.0, 1.2],
          [0.4, -2.2],
          [0.4, 0],
          [0.4, 2.2],
          [2.8, -2.4],
          [2.8, 0],
          [2.8, 2.4],
        ];
        return (
          <g>
            {barrels.map(([bx, by], i) => (
              <g key={i}>
                <circle cx={bx} cy={by} r={1.05} fill="#F5C400" stroke="#1A2230" strokeWidth={0.2} />
                <circle cx={bx} cy={by} r={0.5} fill="#1A2230" />
              </g>
            ))}
          </g>
        );
      }

      case 'crash_cushion_quadguard':
        return (
          <g>
            <polygon points="-6,-1.2 5,-2.4 5,2.4 -6,1.2" fill="#D4D8DD" stroke="#334155" strokeWidth={0.24} />
            <rect x={-6.4} y={-1.5} width={2.2} height={3.0} fill="#F5C400" stroke="#1A2230" strokeWidth={0.2} />
            <line x1={-6.4} y1={-1.5} x2={-4.2} y2={1.5} stroke="#1A2230" strokeWidth={0.35} />
            <line x1={-4.2} y1={-1.5} x2={-6.4} y2={1.5} stroke="#1A2230" strokeWidth={0.35} />
            {[-2, 0.5, 3].map((x) => (
              <line key={x} x1={x} y1={-2.0} x2={x} y2={2.0} stroke="#64748B" strokeWidth={0.22} />
            ))}
          </g>
        );

      case 'storm_inlet':
        return (
          <g>
            <rect x={-2.6} y={-1.5} width={5.2} height={3.0} fill="#64748B" stroke="#1E293B" strokeWidth={0.24} />
            {[-1.8, -0.9, 0, 0.9, 1.8].map((x) => (
              <line key={x} x1={x} y1={-1.3} x2={x} y2={1.3} stroke="#1E293B" strokeWidth={0.28} />
            ))}
          </g>
        );

      case 'fire_hydrant':
        return (
          <g>
            <circle cx={0} cy={0} r={1.6} fill="#DC2626" stroke="#7F1D1D" strokeWidth={0.25} />
            <line x1={-2.1} y1={0} x2={2.1} y2={0} stroke="#DC2626" strokeWidth={0.7} />
            <circle cx={0} cy={0} r={0.55} fill="#FCA5A5" />
          </g>
        );

      case 'aps_pushbutton':
        return (
          <g>
            <circle cx={0} cy={0} r={1.2} fill="#1E293B" stroke="#FFFFFF" strokeWidth={0.22} />
            <circle cx={0} cy={0} r={0.65} fill="#F5C400" />
            <text x={0} y={-2.0} textAnchor="middle" fill="#1A2230" fontSize={1.5} fontWeight={700} fontFamily="Inter, sans-serif">
              APS
            </text>
          </g>
        );

      case 'bus_stop_shelter':
        return (
          <g>
            <rect x={-7} y={-2.6} width={14} height={5.2} rx={0.4} fill="#1E40AF" stroke="#FFFFFF" strokeWidth={0.28} opacity={0.9} />
            <rect x={-5.8} y={-1.5} width={11.6} height={3.0} fill="rgba(255,255,255,0.22)" />
            <text x={0} y={0.2} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={1.7} fontWeight={800} fontFamily="Inter, sans-serif">
              UTA BUS
            </text>
          </g>
        );

      case 'rail_crossing_gate':
        return (
          <g>
            {/* UDOT ST-7 RR Crossing Gate Arm (red/white striped) + mast */}
            <circle cx={-8} cy={0} r={1.4} fill="#CBD5E1" stroke="#1E293B" strokeWidth={0.28} />
            <rect x={-6.8} y={-0.65} width={16} height={1.3} fill="#FFFFFF" stroke="#1E293B" strokeWidth={0.16} />
            {[-5, -1, 3, 7].map((x) => (
              <rect key={x} x={x} y={-0.65} width={2.0} height={1.3} fill="#DC2626" />
            ))}
            <text x={1} y={-1.8} textAnchor="middle" fill="#1A2230" fontSize={1.65} fontWeight={800} fontFamily="Inter, sans-serif">
              R X R GATE
            </text>
          </g>
        );

      case 'utility_pole':
        return (
          <g>
            <circle cx={0} cy={0} r={1.25} fill="#785437" stroke="#3B2717" strokeWidth={0.24} />
            <circle cx={0} cy={0} r={0.4} fill="#A37752" />
          </g>
        );

      // --- INSTRUCTOR SOLUTION OVERLAY TTC DEVICES ---
      case 'ttc_cone_line': {
        const count = Math.max(3, Math.floor(len / 6));
        return (
          <g>
            <line x1={-hl} y1={0} x2={hl} y2={0} stroke="#F97316" strokeWidth={0.22} strokeDasharray="1.5 1.5" opacity={0.65} />
            {Array.from({ length: count }).map((_, i) => {
              const cx = -hl + (i / Math.max(1, count - 1)) * len;
              return (
                <g key={i}>
                  <rect x={cx - 0.95} y={-0.95} width={1.9} height={1.9} rx={0.25} fill="#1E293B" />
                  <circle cx={cx} cy={0} r={0.78} fill="#F97316" />
                  <circle cx={cx} cy={0} r={0.34} fill="#FFFFFF" />
                </g>
              );
            })}
          </g>
        );
      }

      case 'ttc_arrow_board':
        return (
          <g>
            <rect x={-4.8} y={-2.4} width={9.6} height={4.8} rx={0.4} fill="#18181B" stroke="#F5C400" strokeWidth={0.3} />
            <path d="M -3.0 0 L 2.2 0 M 0.4 -1.4 L 2.6 0 L 0.4 1.4" fill="none" stroke="#FACC15" strokeWidth={0.7} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case 'ttc_sign_rwa':
        return (
          <g>
            <polygon points="0,-3.4 3.4,0 0,3.4 -3.4,0" fill="#F97316" stroke="#18181B" strokeWidth={0.3} />
            <text x={0} y={0.2} textAnchor="middle" dominantBaseline="central" fill="#18181B" fontSize={1.35} fontWeight={800} fontFamily="Inter, sans-serif">
              {asset.label.slice(0, 6).toUpperCase()}
            </text>
          </g>
        );

      case 'ttc_temp_ramp':
        return (
          <g>
            <rect x={-3.5} y={-2.2} width={7} height={4.4} fill="#FACC15" stroke="#1A2230" strokeWidth={0.25} rx={0.2} />
            <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#1A2230" fontSize={1.4} fontWeight={800} fontFamily="Inter, sans-serif">
              ADA RAMP
            </text>
          </g>
        );

      case 'ttc_barricade_t3':
        return (
          <g>
            <rect x={-4.2} y={-1.1} width={8.4} height={2.2} fill="#FFFFFF" stroke="#1A2230" strokeWidth={0.22} />
            {[-3.4, -1.0, 1.4].map((x) => (
              <polygon key={x} points={`${x},-1.1 ${x + 1.4},-1.1 ${x + 0.6},1.1 ${x - 0.8},1.1`} fill="#F97316" />
            ))}
          </g>
        );

      case 'ttc_flagger':
        return (
          <g>
            <circle cx={0} cy={0} r={2.2} fill="#D9F99D" stroke="#1A2230" strokeWidth={0.28} />
            <polygon points="-1.2,-0.8 1.2,-0.8 1.6,0 1.2,0.8 -1.2,0.8 -1.6,0" fill="#DC2626" />
            <text x={0} y={-3.1} textAnchor="middle" fill="#1A2230" fontSize={1.55} fontWeight={800} fontFamily="Inter, sans-serif">
              FLAGGER
            </text>
          </g>
        );

      case 'utility_manhole':
        return (
          <g>
            <circle cx={0} cy={0} r={2.0} fill="#CBD5E1" stroke="#334155" strokeWidth={0.32} />
            <circle cx={0} cy={0} r={1.35} fill="none" stroke="#475569" strokeWidth={0.2} strokeDasharray="0.9 0.7" />
            <text x={0} y={0.2} textAnchor="middle" dominantBaseline="central" fill="#0F172A" fontSize={1.15} fontWeight={800} fontFamily="JetBrains Mono, monospace">
              MH
            </text>
          </g>
        );

      case 'culvert_headwall':
        return (
          <g>
            <rect x={-3.2} y={-1.4} width={6.4} height={2.8} fill="#94A3B8" stroke="#1E293B" strokeWidth={0.28} />
            <line x1={-1.6} y1={-3.5} x2={-1.6} y2={3.5} stroke="#0EA5E9" strokeWidth={0.45} strokeDasharray="1.8 1.2" />
            <line x1={1.6} y1={-3.5} x2={1.6} y2={3.5} stroke="#0EA5E9" strokeWidth={0.45} strokeDasharray="1.8 1.2" />
          </g>
        );

      case 'streetlight_pole':
        return (
          <g>
            <circle cx={0} cy={-6} r={12} fill="#FEF08A" opacity={0.18} />
            <line x1={0} y1={0} x2={0} y2={-6.5} stroke="#64748B" strokeWidth={0.55} />
            <ellipse cx={0} cy={-6.5} rx={1.5} ry={0.85} fill="#FEF08A" stroke="#1E293B" strokeWidth={0.24} />
            <circle cx={0} cy={0} r={1.25} fill="#334155" stroke="#E2E8F0" strokeWidth={0.3} />
          </g>
        );

      case 'its_vms_gantry':
        return (
          <g>
            <line x1={-1.6} y1={-16} x2={-1.6} y2={16} stroke="#475569" strokeWidth={0.65} />
            <line x1={1.6} y1={-16} x2={1.6} y2={16} stroke="#475569" strokeWidth={0.65} />
            <rect x={-2.3} y={-11} width={4.6} height={22} fill="#0F172A" stroke="#94A3B8" strokeWidth={0.35} rx={0.4} />
            <text x={0} y={0} textAnchor="middle" dominantBaseline="central" transform="rotate(-90)" fill="#FBBF24" fontSize={2.0} fontWeight={800} fontFamily="JetBrains Mono, monospace">
              UDOT VMS / DMS
            </text>
            <circle cx={0} cy={-16} r={1.3} fill="#334155" stroke="#E2E8F0" strokeWidth={0.28} />
            <circle cx={0} cy={16} r={1.3} fill="#334155" stroke="#E2E8F0" strokeWidth={0.28} />
          </g>
        );

      case 'its_cctv_pole':
        return (
          <g>
            <circle cx={0} cy={0} r={1.6} fill="#1E293B" stroke="#38BDF8" strokeWidth={0.38} />
            <polygon points="1.4,-1.0 4.0,-2.0 4.0,2.0 1.4,1.0" fill="rgba(56,189,248,0.28)" stroke="#0284C7" strokeWidth={0.25} />
            <text x={0} y={-2.5} textAnchor="middle" fill="#0369A1" fontSize={1.45} fontWeight={800} fontFamily="JetBrains Mono, monospace">
              CCTV
            </text>
          </g>
        );

      case 'signal_cabinet':
        return (
          <g>
            <rect x={-2.6} y={-1.9} width={5.2} height={3.8} fill="#CBD5E1" stroke="#1E293B" strokeWidth={0.32} rx={0.3} />
            <line x1={-2.6} y1={0} x2={2.6} y2={0} stroke="#64748B" strokeWidth={0.2} />
            <text x={0} y={0.2} textAnchor="middle" dominantBaseline="central" fill="#0F172A" fontSize={1.35} fontWeight={800} fontFamily="JetBrains Mono, monospace">
              CTRL
            </text>
          </g>
        );

      case 'hawk_beacon':
        return (
          <g>
            <line x1={0} y1={0} x2={0} y2={-9} stroke="#475569" strokeWidth={0.55} />
            <rect x={-1.3} y={-7.5} width={2.6} height={4.4} fill="#18181B" stroke="#FACC15" strokeWidth={0.28} rx={0.3} />
            <circle cx={-0.55} cy={-6.4} r={0.45} fill="#EF4444" />
            <circle cx={0.55} cy={-6.4} r={0.45} fill="#EF4444" />
            <circle cx={0} cy={-4.6} r={0.5} fill="#FACC15" />
            <circle cx={0} cy={0} r={1.2} fill="#334155" stroke="#FFFFFF" strokeWidth={0.28} />
          </g>
        );

      case 'sign_stop':
        return (
          <g>
            <polygon points="-1.2,-2.8 1.2,-2.8 2.8,-1.2 2.8,1.2 1.2,2.8 -1.2,2.8 -2.8,1.2 -2.8,-1.2" fill="#DC2626" stroke="#FFFFFF" strokeWidth={0.35} />
            <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={1.45} fontWeight={900} fontFamily="Inter, sans-serif">
              STOP
            </text>
          </g>
        );

      case 'sign_yield':
        return (
          <g>
            <polygon points="-2.8,-2.2 2.8,-2.2 0,2.8" fill="#FFFFFF" stroke="#DC2626" strokeWidth={0.65} />
            <text x={0} y={-0.7} textAnchor="middle" dominantBaseline="central" fill="#DC2626" fontSize={1.1} fontWeight={900} fontFamily="Inter, sans-serif">
              YIELD
            </text>
          </g>
        );

      case 'sign_speed_limit':
        return (
          <g>
            <rect x={-2.2} y={-2.8} width={4.4} height={5.6} fill="#FFFFFF" stroke="#18181B" strokeWidth={0.32} rx={0.35} />
            <text x={0} y={-1.2} textAnchor="middle" fill="#18181B" fontSize={0.95} fontWeight={800} fontFamily="Inter, sans-serif">
              SPEED
            </text>
            <text x={0} y={1.4} textAnchor="middle" fill="#18181B" fontSize={2.1} fontWeight={900} fontFamily="Inter, sans-serif">
              {asset.label.match(/\d+/)?.[0] ?? '35'}
            </text>
          </g>
        );

      case 'sign_one_way':
        return (
          <g>
            <rect x={-3.6} y={-1.5} width={7.2} height={3.0} fill="#18181B" stroke="#FFFFFF" strokeWidth={0.25} rx={0.25} />
            <polygon points="-2.5,-0.5 1.1,-0.5 1.1,-1.05 2.7,0 1.1,1.05 1.1,0.5 -2.5,0.5" fill="#FFFFFF" />
          </g>
        );

      case 'sign_do_not_enter':
        return (
          <g>
            <circle cx={0} cy={0} r={2.6} fill="#DC2626" stroke="#FFFFFF" strokeWidth={0.35} />
            <rect x={-1.9} y={-0.55} width={3.8} height={1.1} fill="#FFFFFF" />
          </g>
        );

      case 'sign_signal_ahead':
      case 'sign_lane_ends':
      case 'sign_merge':
        return (
          <g>
            <polygon points="0,-3.2 3.2,0 0,3.2 -3.2,0" fill="#FACC15" stroke="#18181B" strokeWidth={0.3} />
            <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#18181B" fontSize={1.15} fontWeight={900} fontFamily="Inter, sans-serif">
              {asset.kind === 'sign_signal_ahead' ? 'SIG' : asset.kind === 'sign_merge' ? 'MRG' : 'ENDS'}
            </text>
          </g>
        );

      case 'sign_ped_crossing':
        return (
          <g>
            <polygon points="0,-3.2 3.2,0 0,3.2 -3.2,0" fill="#D9F99D" stroke="#18181B" strokeWidth={0.3} />
            <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#18181B" fontSize={1.25} fontWeight={900} fontFamily="Inter, sans-serif">
              PED
            </text>
          </g>
        );

      case 'sign_exit_gantry':
        return (
          <g>
            <line x1={0} y1={-15} x2={0} y2={15} stroke="#64748B" strokeWidth={0.75} />
            <rect x={-2.4} y={-10} width={4.8} height={20} fill="#047857" stroke="#FFFFFF" strokeWidth={0.38} rx={0.4} />
            <text x={0} y={0} textAnchor="middle" dominantBaseline="central" transform="rotate(-90)" fill="#FFFFFF" fontSize={1.9} fontWeight={800} fontFamily="Inter, sans-serif">
              {asset.label.slice(0, 14).toUpperCase()}
            </text>
          </g>
        );

      case 'ttc_sign_lane_closed':
      case 'ttc_sign_detour':
        return (
          <g>
            <polygon points="0,-3.4 3.4,0 0,3.4 -3.4,0" fill="#F97316" stroke="#18181B" strokeWidth={0.3} />
            <text x={0} y={0.2} textAnchor="middle" dominantBaseline="central" fill="#18181B" fontSize={1.2} fontWeight={900} fontFamily="Inter, sans-serif">
              {asset.kind === 'ttc_sign_detour' ? 'DETOUR' : 'CLOSED'}
            </text>
          </g>
        );
    }
  };

  return (
    <g
      transform={`translate(${asset.x} ${asset.y}) rotate(${asset.rotation || 0})`}
      style={{ cursor: forExport ? 'default' : 'grab' }}
      onMouseDown={onMouseDown}
      onClick={(e) => e.stopPropagation()}
    >
      {renderBody()}
      {!forExport && isSelected && (
        <rect
          x={-(asset.lengthFt ? hl + 1.5 : 5.5)}
          y={-4.5}
          width={asset.lengthFt ? len + 3 : 11}
          height={9}
          fill="none"
          stroke="#2563EB"
          strokeWidth={0.45}
          strokeDasharray="1.8 1.2"
          rx={0.8}
        />
      )}
    </g>
  );
}

/**
 * Crisp CAD / NACTO-style dimension callout matching reference photo 2 (e.g. "60.0' MIXING ZONE").
 */
export function DimensionCalloutItem({
  dim,
  isSelected,
  forExport,
  onClick,
}: {
  dim: DimensionCallout;
  isSelected: boolean;
  forExport: boolean;
  onClick?: (e: ReactMouseEvent) => void;
}) {
  const dx = dim.x2 - dim.x1;
  const dy = dim.y2 - dim.y1;
  const len = Math.max(0.1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const off = dim.offsetFt || 8;

  const ox1 = dim.x1 + nx * off;
  const oy1 = dim.y1 + ny * off;
  const ox2 = dim.x2 + nx * off;
  const oy2 = dim.y2 + ny * off;
  const mx = (ox1 + ox2) / 2;
  const my = (oy1 + oy2) / 2;
  const color = dim.color || '#D81B60';
  const labelText = dim.label || `${len.toFixed(1)}'`;
  const pillW = Math.max(12, labelText.length * 1.45 + 3);

  return (
    <g
      style={{ cursor: forExport ? 'default' : 'pointer' }}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
    >
      {/* Extension ticks */}
      <line x1={dim.x1} y1={dim.y1} x2={ox1 + nx * 1.2} y2={oy1 + ny * 1.2} stroke={color} strokeWidth={0.28} />
      <line x1={dim.x2} y1={dim.y2} x2={ox2 + nx * 1.2} y2={oy2 + ny * 1.2} stroke={color} strokeWidth={0.28} />
      {/* Dimension line */}
      <line x1={ox1} y1={oy1} x2={ox2} y2={oy2} stroke={color} strokeWidth={0.36} />
      <circle cx={ox1} cy={oy1} r={0.55} fill={color} />
      <circle cx={ox2} cy={oy2} r={0.55} fill={color} />
      {/* Label pill */}
      <rect
        x={mx - pillW / 2}
        y={my - 2.1}
        width={pillW}
        height={4.2}
        rx={0.7}
        fill="rgba(255,255,255,0.94)"
        stroke={isSelected && !forExport ? '#2563EB' : color}
        strokeWidth={isSelected && !forExport ? 0.5 : 0.25}
      />
      <text
        x={mx}
        y={my + 0.15}
        textAnchor="middle"
        dominantBaseline="central"
        fill={color}
        fontSize={2.05}
        fontWeight={700}
        fontFamily="JetBrains Mono, monospace"
      >
        {labelText}
      </text>
    </g>
  );
}

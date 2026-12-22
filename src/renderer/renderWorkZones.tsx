import { UDOT_COLORS } from '../standards/udotMutcd';
import type { WorkZoneOverlay } from '../types/road';

export function WorkZoneItem({
  wz,
  isSelected,
  forExport,
  onMouseDown,
}: {
  wz: WorkZoneOverlay;
  isSelected: boolean;
  forExport: boolean;
  onMouseDown?: (e: React.MouseEvent) => void;
}) {
  const hw = wz.widthFt / 2;
  const hh = wz.heightFt / 2;
  const isManhole = wz.kind === 'manhole';

  return (
    <g
      transform={`translate(${wz.x} ${wz.y}) rotate(${wz.rotation || 0})`}
      style={{ cursor: forExport ? 'default' : 'grab' }}
      onMouseDown={onMouseDown}
      onClick={(e) => e.stopPropagation()}
    >
      {isManhole ? (
        <>
          <circle
            cx={0}
            cy={0}
            r={Math.min(hw, hh)}
            fill="rgba(240, 106, 26, 0.25)"
            stroke={UDOT_COLORS.workZoneOrange}
            strokeWidth={0.55}
            strokeDasharray="1.8 1.2"
          />
          <circle cx={0} cy={0} r={Math.min(hw, hh) * 0.42} fill="#5C626B" stroke="#2B3038" strokeWidth={0.35} />
        </>
      ) : (
        <>
          <rect
            x={-hw}
            y={-hh}
            width={wz.widthFt}
            height={wz.heightFt}
            fill="url(#pat-workzone-hatch)"
            stroke={UDOT_COLORS.workZoneOrange}
            strokeWidth={0.55}
            rx={0.8}
          />
          <rect
            x={-hw}
            y={-hh}
            width={wz.widthFt}
            height={wz.heightFt}
            fill="rgba(240, 106, 26, 0.16)"
            rx={0.8}
          />
        </>
      )}
      <rect
        x={-Math.min(hw - 0.5, 11)}
        y={-2.2}
        width={Math.min(wz.widthFt - 1, 22)}
        height={4.4}
        rx={0.8}
        fill="rgba(26, 34, 48, 0.86)"
      />
      <text
        x={0}
        y={0.2}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#FFFFFF"
        fontSize={2.0}
        fontWeight={700}
        fontFamily="Inter, Arial, sans-serif"
        letterSpacing="0.04em"
      >
        {wz.label.toUpperCase()}
      </text>
      {!forExport && isSelected && (
        <rect
          x={-hw - 1.2}
          y={-hh - 1.2}
          width={wz.widthFt + 2.4}
          height={wz.heightFt + 2.4}
          fill="none"
          stroke="#2563EB"
          strokeWidth={0.5}
          strokeDasharray="2 1.2"
          rx={1.2}
        />
      )}
    </g>
  );
}

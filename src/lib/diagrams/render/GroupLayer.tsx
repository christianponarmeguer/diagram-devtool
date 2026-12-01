/** Contenedores: zonas C4 (fondo subtle, borde discontinuo, pestaña), carriles y cajas de agrupación. */
import { v } from '../themes'
import { GROUP_TAB_H, textWidth } from '../layout/geometry'
import type { DiagramGroup } from '../types'
import { textStyle } from './nodes/common'

export interface GroupLayerProps {
  groups: DiagramGroup[]
  selected: Set<string>
  dim: boolean
  editMode: boolean
  onPointerDown?: (ev: React.PointerEvent, g: DiagramGroup) => void
  onDoubleClick?: (g: DiagramGroup) => void
}

const LANE_LABEL_W = 32

export function GroupLayer({ groups, selected, dim, editMode, onPointerDown, onDoubleClick }: GroupLayerProps) {
  const lanes = groups.filter((g) => g.kind === 'swimlane')
  const others = groups.filter((g) => g.kind !== 'swimlane')
  return (
    <g className={`dt-groups${dim ? ' dt-dim' : ''}`}>
      {lanes.map((g, i) => {
        if (g.width == null || g.height == null) return null
        const sel = selected.has(g.id)
        return (
          <g key={g.id} data-group-id={g.id} transform={`translate(${g.x ?? 0},${g.y ?? 0})`} onPointerDown={(e) => onPointerDown?.(e, g)} onDoubleClick={() => onDoubleClick?.(g)}>
            <rect width={g.width} height={g.height} style={{ fill: i % 2 ? v('canvas') : v('header'), stroke: sel ? v('accent') : v('border'), strokeWidth: sel ? 1.5 : 1 }} />
            <rect width={LANE_LABEL_W} height={g.height} style={{ fill: v('header'), stroke: v('border') }} />
            <text
              transform={`translate(${LANE_LABEL_W / 2},${g.height / 2}) rotate(-90)`}
              textAnchor="middle"
              dominantBaseline="central"
              style={{ ...textStyle(11, 'muted', 600), letterSpacing: '0.04em', cursor: editMode ? 'text' : 'default' }}
            >
              {g.label}
            </text>
          </g>
        )
      })}
      {others.map((g) => {
        if (g.width == null || g.height == null) return null
        const sel = selected.has(g.id)
        const tw = textWidth(g.label, 11) + 20
        const zone = g.kind === 'zone'
        return (
          <g key={g.id} data-group-id={g.id} transform={`translate(${g.x ?? 0},${g.y ?? 0})`} onPointerDown={(e) => onPointerDown?.(e, g)} onDoubleClick={() => onDoubleClick?.(g)}>
            <rect
              width={g.width}
              height={g.height}
              rx={10}
              style={{ fill: zone ? v('header') : 'transparent', fillOpacity: zone ? 0.7 : 0, stroke: sel ? v('accent') : v('line'), strokeWidth: sel ? 1.5 : 1, strokeDasharray: '6 4' }}
            />
            <path
              d={`M0,10 a10,10 0 0 1 10,-10 H${tw} a6,6 0 0 1 6,6 V${GROUP_TAB_H - 6} a6,6 0 0 1 -6,6 H0 Z`}
              style={{ fill: zone ? v('card') : v('header'), stroke: sel ? v('accent') : v('border') }}
            />
            <text x={10} y={GROUP_TAB_H / 2} dominantBaseline="central" style={{ ...textStyle(11, zone ? 'text' : 'muted', 600), cursor: editMode ? 'move' : 'default' }}>
              {g.label}
            </text>
          </g>
        )
      })}
    </g>
  )
}

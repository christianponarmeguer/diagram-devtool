/** Tarjeta `lineage` (Origen/Transformación/Destino) y `deps` (Tabla, Vista, Trigger, Función, Archivo). */
import { kindColor, v } from '../../themes'
import { HEADER_H, STRIPE_H, rowCenterY, visibleRows } from '../../layout/geometry'
import { CardFrame, Icon, KIND_LABEL, LockBadge, PortHandles, textStyle, type NodeRenderProps } from './common'

export function LineageNode({ node, type, box, uid, selected, editMode, showLocks }: NodeRenderProps) {
  const w = box.width
  const h = box.height
  const locked = !!node.lock && showLocks
  const color = locked ? 'locked' : kindColor(node.kind)
  const rows = visibleRows(node)
  const hy = STRIPE_H + HEADER_H / 2
  const kindLabel = node.subtitle ?? KIND_LABEL[node.kind ?? ''] ?? node.kind ?? ''
  return (
    <>
      <CardFrame id={node.id} uid={uid} w={w} h={h} stripe={color} selected={selected} stale={node.ref?.stale}>
        {rows.length > 0 && (
          <>
            <rect y={STRIPE_H} width={w} height={HEADER_H} style={{ fill: v('header') }} />
            <line x1={0} x2={w} y1={STRIPE_H + HEADER_H} y2={STRIPE_H + HEADER_H} style={{ stroke: v('border') }} />
          </>
        )}
      </CardFrame>
      <Icon kind={node.kind ?? 'table'} x={12} y={hy - 7} color={color} />
      <text x={34} y={hy - (kindLabel ? 6 : 0)} dominantBaseline="central" style={textStyle(12.5, 'text', 600, true)}>
        {node.label}
        {node.ref?.stale && <tspan style={textStyle(10.5, 'danger', 500)}>{'  eliminado'}</tspan>}
      </text>
      {kindLabel && (
        <text x={34} y={hy + 8} dominantBaseline="central" style={textStyle(10, 'muted', 500)}>
          {kindLabel}
        </text>
      )}
      {locked && <LockBadge x={w - 10} y={hy} user={node.lock!.user} />}
      {rows.map((r) => {
        const cy = rowCenterY(node, r.id, type)!
        return (
          <g key={r.id} data-row-id={r.id}>
            <circle cx={14} cy={cy} r={2} style={{ fill: v(color) }} />
            <text x={24} y={cy} dominantBaseline="central" style={textStyle(11.5, 'text', 400, true)}>
              {r.name}
            </text>
            <text x={w - 12} y={cy} dominantBaseline="central" textAnchor="end" style={textStyle(10.5, 'muted', 400, true)}>
              {r.type ?? ''}
            </text>
          </g>
        )
      })}
      {editMode && <PortHandles node={node} type={type} w={w} h={h} rowPorts />}
    </>
  )
}

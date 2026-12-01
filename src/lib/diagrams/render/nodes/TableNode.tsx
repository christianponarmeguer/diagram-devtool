/** Tarjeta `er` (tabla/vista) y `class` (atributos/métodos). */
import { MapPin, StickyNote } from 'lucide-react'
import { v } from '../../themes'
import { HEADER_H, ROW_H, STRIPE_H, hiddenRowCount, rowCenterY, visibleRows } from '../../layout/geometry'
import { CardFrame, Icon, LockBadge, Pill, PortHandles, pillWidth, textStyle, type NodeRenderProps } from './common'

const COLLAPSE_MIN = 8

export function TableNode({ node, type, box, uid, selected, editMode, showLocks, onToggleCollapse }: NodeRenderProps) {
  const w = box.width
  const h = box.height
  const isClass = type === 'class'
  const locked = !!node.lock && showLocks
  const stripe = locked ? 'locked' : node.kind === 'view' || node.kind === 'matview' || node.kind === 'interface' ? 'view' : node.kind === 'abstract' ? 'func' : 'table'
  const rows = visibleRows(node)
  const hidden = hiddenRowCount(node)
  const spatial = (node.rows ?? []).some((r) => r.spatial)
  const canCollapse = !isClass && ((node.rows?.length ?? 0) > COLLAPSE_MIN || node.collapsed)
  const firstMethod = isClass ? rows.findIndex((r) => r.section === 'methods') : -1
  const hy = STRIPE_H + HEADER_H / 2
  const stereotype = isClass && node.kind && node.kind !== 'class' ? `«${node.kind}»` : null

  return (
    <>
      <CardFrame id={node.id} uid={uid} w={w} h={h} stripe={stripe} selected={selected} stale={node.ref?.stale}>
        <rect y={STRIPE_H} width={w} height={HEADER_H} style={{ fill: v('header') }} />
        <line x1={0} x2={w} y1={STRIPE_H + HEADER_H} y2={STRIPE_H + HEADER_H} style={{ stroke: v('border') }} />
        {firstMethod > 0 && (
          <line x1={0} x2={w} y1={STRIPE_H + HEADER_H + 4 + firstMethod * ROW_H + 4} y2={STRIPE_H + HEADER_H + 4 + firstMethod * ROW_H + 4} style={{ stroke: v('border') }} />
        )}
      </CardFrame>
      {/* Cabecera */}
      {spatial ? (
        <MapPin x={12} y={hy - 7} size={14} strokeWidth={1.5} style={{ color: v('spatial'), stroke: v('spatial') }} />
      ) : (
        <Icon kind={isClass ? 'class' : (node.kind ?? 'table')} x={12} y={hy - 7} color={stripe === 'locked' ? 'locked' : stripe} />
      )}
      <text x={34} y={hy} dominantBaseline="central" style={textStyle(13, 'text', 600, true)}>
        {node.label}
        {node.ref?.stale && <tspan style={textStyle(10.5, 'danger', 500)}>{'  eliminado'}</tspan>}
      </text>
      {stereotype && (
        <text x={w - 12} y={hy} dominantBaseline="central" textAnchor="end" style={textStyle(10.5, 'muted', 400, true)}>
          {stereotype}
        </text>
      )}
      {locked && <LockBadge x={w - 10} y={hy} user={node.lock!.user} />}
      {!locked && canCollapse && (
        <g
          role="button"
          aria-label={node.collapsed ? 'Mostrar todas las columnas' : 'Solo PK/FK'}
          transform={`translate(${w - 50},${hy - 9})`}
          style={{ cursor: 'pointer' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onToggleCollapse?.(node.id)
          }}
        >
          <rect width={40} height={18} rx={4} style={{ fill: node.collapsed ? v('accentBg') : v('card'), stroke: v('border') }} />
          <text x={20} y={9.5} dominantBaseline="central" textAnchor="middle" style={textStyle(9.5, node.collapsed ? 'accent' : 'muted', 600, true)}>
            PK/FK
          </text>
        </g>
      )}
      {/* Filas */}
      {rows.map((r) => {
        const cy = rowCenterY(node, r.id, type)!
        let x = 12
        const badges = (r.badges ?? []).filter((b) => b === 'PK' || b === 'FK')
        const pills = badges.map((b) => {
          const el = <Pill key={b} x={x} y={cy} text={b} tone={b === 'PK' ? 'accent' : 'muted'} />
          x += pillWidth(b) + 4
          return el
        })
        const name = isClass ? `${r.visibility ?? ''}${r.name}` : r.name
        const nameX = Math.max(x + (badges.length ? 2 : 0), 12)
        const nn = r.badges?.includes('NN')
        return (
          <g key={r.id} data-row-id={r.id}>
            {pills}
            <text x={nameX} y={cy} dominantBaseline="central" style={{ ...textStyle(12, r.spatial ? 'spatial' : 'text', r.badges?.includes('PK') ? 600 : 400, true), fontStyle: isClass && node.kind === 'abstract' && r.section === 'methods' ? 'italic' : undefined }}>
              {name}
              {nn && !isClass && <tspan style={textStyle(10, 'muted', 400, true)}>{' *'}</tspan>}
            </text>
            {r.note && <StickyNote x={nameX + name.length * 7.2 + 8} y={cy - 5.5} size={11} strokeWidth={1.5} style={{ color: v('muted'), stroke: v('muted') }} />}
            {r.spatial ? (
              <>
                <text x={w - 12} y={cy} dominantBaseline="central" textAnchor="end" style={textStyle(11, 'spatial', 500, true)}>
                  {`SRID ${r.spatial.srid ?? '—'}`}
                </text>
                <MapPin x={w - 12 - (`SRID ${r.spatial.srid ?? '—'}`.length * 6.6) - 16} y={cy - 6} size={12} strokeWidth={1.5} style={{ color: v('spatial'), stroke: v('spatial') }} />
              </>
            ) : (
              <text x={w - 12} y={cy} dominantBaseline="central" textAnchor="end" style={textStyle(11, 'muted', 400, true)}>
                {r.type ?? ''}
              </text>
            )}
          </g>
        )
      })}
      {node.collapsed && hidden > 0 && (
        <g
          role="button"
          style={{ cursor: 'pointer' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onToggleCollapse?.(node.id)
          }}
        >
          <rect x={1} y={h - ROW_H - 1} width={w - 2} height={ROW_H} style={{ fill: 'transparent' }} />
          <text x={12} y={h - ROW_H / 2 - 1} dominantBaseline="central" style={textStyle(11, 'accent', 500, true)}>
            {`+${hidden} columnas`}
          </text>
        </g>
      )}
      {editMode && <PortHandles node={node} type={type} w={w} h={h} rowPorts />}
    </>
  )
}

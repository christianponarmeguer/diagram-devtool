/** Capa superior: notas técnicas (DiagramNote) con conector punteado, Smart Guides y conexión en curso. */
import { FONT_MONO, v } from '../themes'
import { anchorFor, center, noteHeight, wrapText, type Box } from '../layout/geometry'
import type { DiagramDocument, DiagramNote, Point } from '../types'
import type { Guide } from '../store'
import { textStyle } from './nodes/common'
import { labelPosition } from './paths'
import { findRoute } from './EdgeLayer'

export interface OverlayLayerProps {
  doc: DiagramDocument
  selected: Set<string>
  guides: Guide[]
  connecting: { from: Point; to: Point } | null
  zoom: number
  editMode: boolean
  onNotePointerDown?: (ev: React.PointerEvent, n: DiagramNote) => void
  onNoteDoubleClick?: (n: DiagramNote) => void
}

export function noteBox(n: DiagramNote): Box {
  const w = n.width ?? 180
  return { x: n.x, y: n.y, width: w, height: noteHeight(n.text, w) }
}

function targetPoint(doc: DiagramDocument, id: string, from: Point): Point | null {
  const node = doc.nodes.find((x) => x.id === id)
  if (node) return anchorFor(node, doc.type, undefined, from, false)
  const g = doc.groups.find((x) => x.id === id)
  if (g && g.width && g.height) {
    const b = { x: g.x ?? 0, y: g.y ?? 0, width: g.width, height: g.height }
    return { x: Math.max(b.x, Math.min(from.x, b.x + b.width)), y: Math.max(b.y, Math.min(from.y, b.y + b.height)) }
  }
  const e = doc.edges.find((x) => x.id === id)
  if (e) {
    const r = findRoute(doc, e.id)
    return r ? labelPosition(r, 'center', 0) : null
  }
  return null
}

export function OverlayLayer({ doc, selected, guides, connecting, zoom, editMode, onNotePointerDown, onNoteDoubleClick }: OverlayLayerProps) {
  const inv = 1 / zoom
  return (
    <g className="dt-overlay">
      {doc.notes.map((n) => {
        const b = noteBox(n)
        const c = center(b)
        const t = n.targetId ? targetPoint(doc, n.targetId, c) : null
        let from: Point = c
        if (t) {
          // Sale del borde de la nota más cercano al objetivo
          const dx = t.x - c.x
          const dy = t.y - c.y
          from = Math.abs(dx) * b.height > Math.abs(dy) * b.width ? { x: dx > 0 ? b.x + b.width : b.x, y: c.y } : { x: c.x, y: dy > 0 ? b.y + b.height : b.y }
        }
        const sel = selected.has(n.id)
        const lines = wrapText(n.text, b.width - 20)
        return (
          <g key={n.id} data-note-id={n.id}>
            {t && (
              <>
                <line x1={from.x} y1={from.y} x2={t.x} y2={t.y} style={{ stroke: v('edge'), strokeWidth: 1.5, strokeDasharray: '2 3', strokeLinecap: 'round' }} />
                <circle cx={t.x} cy={t.y} r={2.5} style={{ fill: v('arrow') }} />
              </>
            )}
            <g
              transform={`translate(${b.x},${b.y})`}
              style={{ cursor: editMode ? 'move' : 'default' }}
              onPointerDown={(e) => onNotePointerDown?.(e, n)}
              onDoubleClick={() => onNoteDoubleClick?.(n)}
            >
              <path
                d={`M0,6 a6,6 0 0 1 6,-6 H${b.width - 12} L${b.width},12 V${b.height - 6} a6,6 0 0 1 -6,6 H6 a6,6 0 0 1 -6,-6 Z`}
                style={{ fill: v('note'), stroke: sel ? v('accent') : v('noteBorder'), strokeWidth: sel ? 1.5 : 1 }}
              />
              <path d={`M${b.width - 12},0 V12 H${b.width}`} style={{ fill: 'none', stroke: sel ? v('accent') : v('noteBorder') }} />
              <rect x={0} y={8} width={2} height={b.height - 16} style={{ fill: v('accent'), fillOpacity: 0.6 }} />
              {lines.map((l, i) => (
                <text key={i} x={10} y={16 + i * 16} dominantBaseline="central" style={textStyle(11.5, 'muted', 400)}>
                  {l}
                </text>
              ))}
            </g>
          </g>
        )
      })}

      {/* Smart Guides */}
      {guides.map((g, i) => (
        <g key={i} style={{ pointerEvents: 'none' }}>
          {g.axis === 'x' ? (
            <line x1={g.pos} x2={g.pos} y1={g.from} y2={g.to} style={{ stroke: v('guide'), strokeWidth: inv }} />
          ) : (
            <line x1={g.from} x2={g.to} y1={g.pos} y2={g.pos} style={{ stroke: v('guide'), strokeWidth: inv }} />
          )}
          {g.distance && (
            <g transform={g.axis === 'x' ? `translate(${g.pos},${g.distance.at}) scale(${inv})` : `translate(${g.distance.at},${g.pos}) scale(${inv})`}>
              <rect x={-18} y={-9} width={36} height={18} rx={4} style={{ fill: v('guide') }} />
              <text textAnchor="middle" dominantBaseline="central" style={{ fontFamily: FONT_MONO, fontSize: 10, fill: '#FFFFFF' }}>
                {Math.round(g.distance.value)}
              </text>
            </g>
          )}
        </g>
      ))}

      {connecting && (
        <line
          x1={connecting.from.x}
          y1={connecting.from.y}
          x2={connecting.to.x}
          y2={connecting.to.y}
          style={{ stroke: v('accent'), strokeWidth: 1.5 * inv, strokeDasharray: `${4 * inv} ${3 * inv}`, pointerEvents: 'none' }}
        />
      )}
    </g>
  )
}

/** Cálculo de Smart Guides y snap para un nodo arrastrado. Puro. */
export function computeGuides(moving: Box, others: Box[], threshold: number): { dx: number; dy: number; guides: Guide[] } {
  const xs = (b: Box) => [b.x, b.x + b.width / 2, b.x + b.width]
  const ys = (b: Box) => [b.y, b.y + b.height / 2, b.y + b.height]
  let bestX: { d: number; pos: number; o: Box } | null = null
  let bestY: { d: number; pos: number; o: Box } | null = null
  for (const o of others) {
    for (const mx of xs(moving))
      for (const ox of xs(o)) {
        const d = ox - mx
        if (Math.abs(d) <= threshold && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d, pos: ox, o }
      }
    for (const my of ys(moving))
      for (const oy of ys(o)) {
        const d = oy - my
        if (Math.abs(d) <= threshold && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d, pos: oy, o }
      }
  }
  const dx = bestX?.d ?? 0
  const dy = bestY?.d ?? 0
  const m = { ...moving, x: moving.x + dx, y: moving.y + dy }
  const guides: Guide[] = []
  if (bestX) {
    const o = bestX.o
    const top = Math.min(m.y, o.y)
    const bottom = Math.max(m.y + m.height, o.y + o.height)
    const gap = m.y > o.y + o.height ? m.y - (o.y + o.height) : o.y > m.y + m.height ? o.y - (m.y + m.height) : 0
    const at = m.y > o.y + o.height ? o.y + o.height + gap / 2 : m.y + m.height + gap / 2
    guides.push({ axis: 'x', pos: bestX.pos, from: top - 8, to: bottom + 8, distance: gap > 0 ? { value: gap, at } : undefined })
  }
  if (bestY) {
    const o = bestY.o
    const left = Math.min(m.x, o.x)
    const right = Math.max(m.x + m.width, o.x + o.width)
    const gap = m.x > o.x + o.width ? m.x - (o.x + o.width) : o.x > m.x + m.width ? o.x - (m.x + m.width) : 0
    const at = m.x > o.x + o.width ? o.x + o.width + gap / 2 : m.x + m.width + gap / 2
    guides.push({ axis: 'y', pos: bestY.pos, from: left - 8, to: right + 8, distance: gap > 0 ? { value: gap, at } : undefined })
  }
  return { dx, dy, guides }
}


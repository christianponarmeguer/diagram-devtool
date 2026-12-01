/**
 * Aristas: halo de separación (5px color canvas) + trazo 1.5px, patrones, puntas en <defs>,
 * etiquetas en píldora JetBrains Mono y Path Tracing (2px acento, resto al 22%).
 */
import { memo } from 'react'
import { FONT_MONO, v } from '../themes'
import { textWidth } from '../layout/geometry'
import { resolveEdgeStyle, type ArrowHead, type DiagramDocument, type DiagramEdge, type EdgePattern } from '../types'
import { assignDecisionVertices, buildRoute, edgeAnchors, labelPosition, separateConvergent, spreadAnchors, type EdgeAnchors, type EdgeRoute } from './paths'
import type { Trace } from './tracing'

export const DASH: Record<EdgePattern, string | undefined> = { solid: undefined, dashed: '6 4', dotted: '2 3' }
const HEADS: ArrowHead[] = ['chevron', 'crowsfoot', 'one', 'triangle-hollow', 'triangle-filled']

export const markerId = (uid: string, head: ArrowHead, state: 'rest' | 'hi') => `${uid}-${head}-${state}`

/** <defs> de puntas propias, en dos estados (reposo / acento). */
export function MarkerDefs({ uid }: { uid: string }) {
  return (
    <>
      {(['rest', 'hi'] as const).flatMap((state) => {
        const color = state === 'hi' ? v('accent') : v('arrow')
        return HEADS.map((h) => {
          const id = markerId(uid, h, state)
          const common = { id, markerUnits: 'userSpaceOnUse' as const, orient: 'auto-start-reverse' }
          switch (h) {
            case 'chevron':
              return (
                <marker key={id} {...common} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={10} markerHeight={10}>
                  <path d="M2,1.5 L8.5,5 L2,8.5" style={{ fill: 'none', stroke: color, strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }} />
                </marker>
              )
            case 'crowsfoot':
              return (
                <marker key={id} {...common} viewBox="0 0 14 14" refX={14} refY={7} markerWidth={14} markerHeight={14}>
                  <path d="M3,7 L14,1.5 M3,7 L14,7 M3,7 L14,12.5" style={{ fill: 'none', stroke: color, strokeWidth: 1.5, strokeLinecap: 'round' }} />
                </marker>
              )
            case 'one':
              return (
                <marker key={id} {...common} viewBox="0 0 14 14" refX={14} refY={7} markerWidth={14} markerHeight={14}>
                  <path d="M8,2 L8,12" style={{ fill: 'none', stroke: color, strokeWidth: 1.5, strokeLinecap: 'round' }} />
                </marker>
              )
            case 'triangle-hollow':
              return (
                <marker key={id} {...common} viewBox="0 0 14 14" refX={13} refY={7} markerWidth={14} markerHeight={14}>
                  <path d="M2,1.5 L13,7 L2,12.5 Z" style={{ fill: v('canvas'), stroke: color, strokeWidth: 1.5, strokeLinejoin: 'round' }} />
                </marker>
              )
            case 'triangle-filled':
              return (
                <marker key={id} {...common} viewBox="0 0 8 6" refX={7.5} refY={3} markerWidth={8} markerHeight={6}>
                  <path d="M0.5,0.5 L7.5,3 L0.5,5.5 Z" style={{ fill: color, stroke: 'none' }} />
                </marker>
              )
            default:
              return null
          }
        })
      })}
    </>
  )
}

export interface EdgeLayerProps {
  doc: DiagramDocument
  uid: string
  trace: Trace | null
  selected: Set<string>
  /** El trazado viene de hover: micro-animación de dirección (lineage/flow). */
  animateTrace: boolean
  editMode: boolean
  onEdgePointerDown?: (ev: React.PointerEvent, edge: DiagramEdge) => void
  onEdgeDoubleClick?: (ev: React.MouseEvent, edge: DiagramEdge) => void
  onEdgeHover?: (id: string | null) => void
  /** Trazos (bajo los nodos) o etiquetas (sobre los nodos). */
  part?: 'lines' | 'labels' | 'all'
}

export interface RoutedEdge {
  edge: DiagramEdge
  route: EdgeRoute
  style: ReturnType<typeof resolveEdgeStyle>
}

export function routeAll(doc: DiagramDocument): RoutedEdge[] {
  const out: RoutedEdge[] = []
  const pending: { e: DiagramEdge; anchors: EdgeAnchors; style: ReturnType<typeof resolveEdgeStyle> }[] = []
  for (const edge of doc.edges) {
    const anchors = edgeAnchors(doc, edge)
    if (anchors) pending.push({ e: edge, anchors, style: resolveEdgeStyle(doc.type, edge) })
  }
  assignDecisionVertices(doc, pending)
  spreadAnchors(doc, pending)
  separateConvergent(doc, pending)
  for (const { e, anchors, style } of pending) {
    const st = anchors.labelAnchor && style.labelAnchor === 'target' ? { ...style, labelAnchor: anchors.labelAnchor } : style
    out.push({ edge: e, route: buildRoute(doc, e, style.geometry, anchors), style: st })
  }
  // Troncos compartidos: punteadas y discontinuas debajo, sólidas encima
  const w = { dotted: 0, dashed: 1, solid: 2 } as const
  return out.sort((a, b) => w[a.style.pattern] - w[b.style.pattern])
}

/** Ruta efectiva (con reparto de anclas) de una arista. */
export function findRoute(doc: DiagramDocument, id: string): EdgeRoute | null {
  return routeAll(doc).find((r) => r.edge.id === id)?.route ?? null
}

export const EdgeLayer = memo(function EdgeLayer({ doc, uid, trace, selected, animateTrace, editMode, onEdgePointerDown, onEdgeDoubleClick, onEdgeHover, part = 'all' }: EdgeLayerProps) {
  const routed = routeAll(doc)
  const animate = doc.type === 'lineage' || doc.type === 'flow'
  const hideLabels = doc.options?.edgeLabels === 'hidden'
  return (
    <g className={part === 'labels' ? 'dt-edge-labels' : 'dt-edges'}>
      {part !== 'labels' && routed.map(({ edge, route, style }) => {
        const hi = selected.has(edge.id) || (trace?.edges.has(edge.id) ?? false)
        const dim = !!trace && !hi
        const state = hi ? 'hi' : 'rest'
        const mStart = style.arrowStart !== 'none' ? `url(#${markerId(uid, style.arrowStart, state)})` : undefined
        const mEnd = style.arrowEnd !== 'none' ? `url(#${markerId(uid, style.arrowEnd, state)})` : undefined
        return (
          <g
            key={edge.id}
            className={`dt-edge${dim ? ' dt-dim' : ''}`}
            data-edge-id={edge.id}
            onPointerDown={onEdgePointerDown ? (ev) => onEdgePointerDown(ev, edge) : undefined}
            onDoubleClick={onEdgeDoubleClick ? (ev) => onEdgeDoubleClick(ev, edge) : undefined}
            onPointerEnter={onEdgeHover ? () => onEdgeHover(edge.id) : undefined}
            onPointerLeave={onEdgeHover ? () => onEdgeHover(null) : undefined}
            style={{ cursor: editMode ? 'pointer' : 'default' }}
          >
            {/* Zona de impacto amplia */}
            <path d={route.d} style={{ fill: 'none', stroke: 'transparent', strokeWidth: 12, pointerEvents: 'stroke' }} />
            {/* Halo: separa cruces en ambos temas */}
            <path d={route.d} style={{ fill: 'none', stroke: v('canvas'), strokeWidth: 5, strokeLinecap: 'round', pointerEvents: 'none' }} />
            <path
              d={route.d}
              markerStart={mStart}
              markerEnd={mEnd}
              style={{
                fill: 'none',
                stroke: hi ? v('accent') : v('edge'),
                strokeWidth: hi ? 2 : 1.5,
                strokeDasharray: DASH[style.pattern],
                strokeLinejoin: 'round',
                opacity: edge.stale ? 0.5 : 1,
                pointerEvents: 'none',
              }}
            />
            {animate && animateTrace && hi && (
              <path
                className="dt-flow-anim"
                d={route.d}
                style={{ fill: 'none', stroke: v('onAccent'), strokeOpacity: 0.55, strokeWidth: 1, strokeDasharray: '3 7', pointerEvents: 'none' }}
              />
            )}
          </g>
        )
      })}
      {!hideLabels &&
        part !== 'lines' &&
        routed.map(({ edge, route, style }) => {
          if (!edge.label) return null
          const hi = selected.has(edge.id) || (trace?.edges.has(edge.id) ?? false)
          const dim = !!trace && !hi
          return (
            <g key={`l-${edge.id}`} onPointerDown={onEdgePointerDown ? (ev) => onEdgePointerDown(ev, edge) : undefined} onDoubleClick={onEdgeDoubleClick ? (ev) => onEdgeDoubleClick(ev, edge) : undefined} style={{ cursor: editMode ? 'pointer' : 'default' }}>
              <EdgeLabel text={edge.label} route={route} anchor={style.labelAnchor} hi={hi} dim={dim} edgeId={edge.id} />
            </g>
          )
        })}
    </g>
  )
})

export function EdgeLabel({ text, route, anchor, hi, dim, edgeId }: { text: string; route: EdgeRoute; anchor: 'target' | 'center' | 'source'; hi: boolean; dim: boolean; edgeId: string }) {
  const w = textWidth(text, 10.5, true) + 14
  const h = 18
  const p = labelPosition(route, anchor, w)
  return (
    <g className={`dt-edge-label${dim ? ' dt-dim' : ''}`} data-edge-id={edgeId} transform={`translate(${Math.round(p.x - w / 2)},${Math.round(p.y - h / 2)})`}>
      <rect width={w} height={h} rx={h / 2} style={{ fill: v('canvas'), stroke: hi ? v('accent') : v('border'), strokeWidth: 1 }} />
      <text x={w / 2} y={h / 2} dominantBaseline="central" textAnchor="middle" style={{ fontFamily: FONT_MONO, fontSize: 10.5, fill: hi ? v('accent') : v('muted') }}>
        {text}
      </text>
    </g>
  )
}

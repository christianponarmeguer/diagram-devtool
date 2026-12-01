/** Generadores de ruta (ortogonal suave r=6, Bézier en S, recta) y utilidades de etiqueta. Puros. */
import { anchorFor, center, nodeBox, type Anchor } from '../layout/geometry'
import { routeKeyFor } from '../layout/elkLayout'
import type { DiagramDocument, DiagramEdge, EdgeGeometry, Point, PortSide } from '../types'

export const CORNER_R = 6
const STUB = 18

const dir = (s: PortSide): Point => (s === 'right' ? { x: 1, y: 0 } : s === 'left' ? { x: -1, y: 0 } : s === 'bottom' ? { x: 0, y: 1 } : { x: 0, y: -1 })
const horiz = (s: PortSide) => s === 'left' || s === 'right'
const add = (p: Point, d: Point, k: number): Point => ({ x: p.x + d.x * k, y: p.y + d.y * k })

export interface EdgeRoute {
  geometry: EdgeGeometry
  /** Polilínea (ortogonal/recta) o [a, c1, c2, b] (Bézier). */
  points: Point[]
  d: string
  a: Anchor
  b: Anchor
}

/** Quita puntos repetidos y colineales. */
export function simplify(pts: Point[]): Point[] {
  const out: Point[] = []
  for (const p of pts) {
    const q = out[out.length - 1]
    if (q && Math.abs(q.x - p.x) < 0.5 && Math.abs(q.y - p.y) < 0.5) continue
    out.push(p)
  }
  for (let i = out.length - 2; i > 0; i--) {
    const a = out[i - 1]
    const b = out[i]
    const c = out[i + 1]
    if ((Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5) || (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5)) out.splice(i, 1)
  }
  return out
}

/** Ruta ortogonal entre dos anclas con salida perpendicular. */
export function orthogonalPoints(a: Anchor, b: Anchor): Point[] {
  const a1 = add(a, dir(a.side), STUB)
  const b1 = add(b, dir(b.side), STUB)
  let mid: Point[]
  if (horiz(a.side) && horiz(b.side)) {
    const forward = a.side !== b.side && (a.side === 'right' ? b1.x >= a1.x : b1.x <= a1.x)
    if (forward) {
      const mx = (a.x + b.x) / 2
      mid = [{ x: mx, y: a.y }, { x: mx, y: b.y }]
      return simplify([a, ...mid, b])
    }
    if (a.side === b.side) {
      const x = a.side === 'right' ? Math.max(a1.x, b1.x) : Math.min(a1.x, b1.x)
      return simplify([a, { x, y: a.y }, { x, y: b.y }, b])
    }
    const my = (a.y + b.y) / 2
    mid = [{ x: a1.x, y: my }, { x: b1.x, y: my }]
  } else if (!horiz(a.side) && !horiz(b.side)) {
    const forward = a.side !== b.side && (a.side === 'bottom' ? b1.y >= a1.y : b1.y <= a1.y)
    if (forward) {
      const my = (a.y + b.y) / 2
      return simplify([a, { x: a.x, y: my }, { x: b.x, y: my }, b])
    }
    if (a.side === b.side) {
      const y = a.side === 'bottom' ? Math.max(a1.y, b1.y) : Math.min(a1.y, b1.y)
      return simplify([a, { x: a.x, y }, { x: b.x, y }, b])
    }
    const mx = (a.x + b.x) / 2
    mid = [{ x: mx, y: a1.y }, { x: mx, y: b1.y }]
  } else if (horiz(a.side)) {
    // horizontal → vertical: esquina simple si es coherente
    const okA = a.side === 'right' ? b.x >= a1.x : b.x <= a1.x
    const okB = b.side === 'top' ? a.y <= b1.y : a.y >= b1.y
    if (okA && okB) return simplify([a, { x: b.x, y: a.y }, b])
    mid = [{ x: a1.x, y: b1.y }]
  } else {
    const okA = a.side === 'bottom' ? b.y >= a1.y : b.y <= a1.y
    const okB = b.side === 'left' ? a.x <= b1.x : a.x >= b1.x
    if (okA && okB) return simplify([a, { x: a.x, y: b.y }, b])
    mid = [{ x: b1.x, y: a1.y }]
  }
  return simplify([a, a1, ...mid, b1, b])
}

/** Polilínea con esquinas redondeadas de radio r. */
export function roundedPath(pts: Point[], r = CORNER_R): string {
  if (pts.length < 2) return ''
  let d = `M${f(pts[0].x)},${f(pts[0].y)}`
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y)
    const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y)
    const rr = Math.min(r, l1 / 2, l2 / 2)
    if (rr < 0.5) {
      d += ` L${f(p1.x)},${f(p1.y)}`
      continue
    }
    const s = { x: p1.x - ((p1.x - p0.x) / l1) * rr, y: p1.y - ((p1.y - p0.y) / l1) * rr }
    const e = { x: p1.x + ((p2.x - p1.x) / l2) * rr, y: p1.y + ((p2.y - p1.y) / l2) * rr }
    d += ` L${f(s.x)},${f(s.y)} Q${f(p1.x)},${f(p1.y)} ${f(e.x)},${f(e.y)}`
  }
  const last = pts[pts.length - 1]
  return `${d} L${f(last.x)},${f(last.y)}`
}

export function bezierPoints(a: Anchor, b: Anchor): Point[] {
  const span = horiz(a.side) ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y)
  const k = Math.max(40, span / 2)
  return [a, add(a, dir(a.side), k), add(b, dir(b.side), k), b]
}

const f = (n: number) => Math.round(n * 10) / 10

export function bezierPath(p: Point[]): string {
  const [a, c1, c2, b] = p
  return `M${f(a.x)},${f(a.y)} C${f(c1.x)},${f(c1.y)} ${f(c2.x)},${f(c2.y)} ${f(b.x)},${f(b.y)}`
}

export interface EdgeAnchors {
  a: Anchor
  b: Anchor
  self?: boolean
}

/** Anclas de una arista (una sola orientación para ambos extremos: evita rutas en L que atraviesan nodos). */
export function edgeAnchors(doc: DiagramDocument, e: DiagramEdge): EdgeAnchors | null {
  const s = doc.nodes.find((n) => n.id === e.source)
  const t = doc.nodes.find((n) => n.id === e.target)
  if (!s || !t) return null
  const sb = nodeBox(s, doc.type)
  const tb = nodeBox(t, doc.type)
  if (s.id === t.id) {
    return { a: { x: sb.x + sb.width, y: sb.y + sb.height * 0.35, side: 'right' }, b: { x: sb.x + sb.width, y: sb.y + sb.height * 0.7, side: 'right' }, self: true }
  }
  const sc = center(sb)
  const tc = center(tb)
  const nx = Math.abs(tc.x - sc.x) / ((sb.width + tb.width) / 2)
  const ny = Math.abs(tc.y - sc.y) / ((sb.height + tb.height) / 2)
  const dirn = doc.options?.direction ?? (doc.type === 'class' ? 'UP' : doc.type === 'state' ? 'DOWN' : 'RIGHT')
  const bias = dirn === 'RIGHT' ? 1.35 : 0.75
  const orient: 'h' | 'v' = nx * bias >= ny ? 'h' : 'v'
  return { a: anchorFor(s, doc.type, e.sourcePort, tc, true, orient), b: anchorFor(t, doc.type, e.targetPort, sc, true, orient) }
}

/** Ruta a partir de anclas ya resueltas. */
export function buildRoute(doc: DiagramDocument, e: DiagramEdge, geometry: EdgeGeometry, anchors: EdgeAnchors): EdgeRoute {
  const { a, b } = anchors
  if (anchors.self) {
    const pts = [a, { x: a.x + 28, y: a.y }, { x: a.x + 28, y: b.y }, b]
    return { geometry: 'orthogonal', points: pts, d: roundedPath(pts), a, b }
  }
  if (geometry === 'straight') {
    return { geometry, points: [a, b], d: `M${f(a.x)},${f(a.y)} L${f(b.x)},${f(b.y)}`, a, b }
  }
  if (geometry === 'bezier') {
    const pts = bezierPoints(a, b)
    return { geometry, points: pts, d: bezierPath(pts), a, b }
  }
  const pts = e.points && e.points.length >= 2 && e.routeKey === routeKeyFor(doc, e) ? simplify(e.points) : orthogonalPoints(a, b)
  return { geometry, points: pts, d: roundedPath(pts), a, b }
}

/** Calcula la ruta de una arista con su geometría efectiva. */
export function routeEdge(doc: DiagramDocument, e: DiagramEdge, geometry: EdgeGeometry): EdgeRoute | null {
  const anchors = edgeAnchors(doc, e)
  return anchors ? buildRoute(doc, e, geometry, anchors) : null
}

/**
 * Reparte en el lado del nodo las anclas sin puerto que comparten (nodo, lado),
 * ordenadas por la posición del otro extremo: evita troncos encimados.
 */
export function spreadAnchors(doc: DiagramDocument, list: { e: DiagramEdge; anchors: EdgeAnchors }[]) {
  const buckets = new Map<string, { anchor: Anchor; other: Point; node: string }[]>()
  for (const { e, anchors } of list) {
    if (anchors.self) continue
    const ends: [string, string | undefined, Anchor, Anchor][] = [
      [e.source, e.sourcePort, anchors.a, anchors.b],
      [e.target, e.targetPort, anchors.b, anchors.a],
    ]
    for (const [node, port, anchor, other] of ends) {
      if (port) continue
      const n = doc.nodes.find((x) => x.id === node)
      if (!n || n.shape === 'initial' || n.shape === 'final' || n.shape === 'decision' || n.shape === 'choice') continue
      const key = `${node}|${anchor.side}`
      ;(buckets.get(key) ?? buckets.set(key, []).get(key)!).push({ anchor, other, node })
    }
  }
  for (const items of buckets.values()) {
    if (items.length < 2) continue
    const n = doc.nodes.find((x) => x.id === items[0].node)!
    const b = nodeBox(n, doc.type)
    const horizontalSide = items[0].anchor.side === 'top' || items[0].anchor.side === 'bottom'
    const span = (horizontalSide ? b.width : b.height) * 0.6
    const step = Math.min(14, span / (items.length - 1))
    items.sort((p, q) => (horizontalSide ? p.other.x - q.other.x : p.other.y - q.other.y))
    items.forEach((it, i) => {
      const off = (i - (items.length - 1) / 2) * step
      if (horizontalSide) it.anchor.x += off
      else it.anchor.y += off
    })
  }
}

// ── Puntos sobre la ruta (etiquetas, barra contextual) ─────────────────────
function cubicAt(p: Point[], t: number): Point {
  const [a, b, c, d] = p
  const u = 1 - t
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
  }
}

/** Polilínea muestreada (Bézier → 24 segmentos). */
export function sampled(route: EdgeRoute): Point[] {
  if (route.geometry !== 'bezier') return route.points
  return Array.from({ length: 25 }, (_, i) => cubicAt(route.points, i / 24))
}

export function pathLength(pts: Point[]): number {
  let l = 0
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  return l
}

/** Punto a una distancia `dist` desde el inicio (o desde el final si fromEnd). */
export function pointAlong(pts: Point[], dist: number, fromEnd = false): Point {
  const seq = fromEnd ? [...pts].reverse() : pts
  let left = Math.max(0, dist)
  for (let i = 1; i < seq.length; i++) {
    const l = Math.hypot(seq[i].x - seq[i - 1].x, seq[i].y - seq[i - 1].y)
    if (left <= l && l > 0) {
      const t = left / l
      return { x: seq[i - 1].x + (seq[i].x - seq[i - 1].x) * t, y: seq[i - 1].y + (seq[i].y - seq[i - 1].y) * t }
    }
    left -= l
  }
  return seq[seq.length - 1]
}

export function labelPosition(route: EdgeRoute, anchor: 'target' | 'center' | 'source', labelWidth: number): Point {
  const pts = sampled(route)
  const len = pathLength(pts)
  if (anchor === 'center') return pointAlong(pts, len / 2)
  const d = Math.min(len / 2, 22 + labelWidth / 2)
  return pointAlong(pts, d, anchor === 'target')
}

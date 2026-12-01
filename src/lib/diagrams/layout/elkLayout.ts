/**
 * Adaptador elkjs: layered + ORTHOGONAL, puertos por fila, contenedores anidados.
 * Respeta estrictamente los nodos `pinned: true` (conservan x/y; el resto se acomoda alrededor).
 */
import ELK from 'elkjs/lib/elk.bundled.js'
import type { ElkExtendedEdge, ElkNode, ElkPort } from 'elkjs/lib/elk-api'
import { resolveEdgeStyle, type DiagramDocument, type DiagramEdge, type DiagramGroup, type DiagramNode, type Point } from '../types'
import { GROUP_PAD, GROUP_TAB_H, HEADER_H, STRIPE_H, measureNode, nodeBox, rowCenterY, snap, textWidth, usesRows, visibleRows, type Box } from './geometry'

let elk: InstanceType<typeof ELK> | null = null
const getElk = () => (elk ??= new ELK())

export interface LayoutOptions {
  /** Ignora `pinned` y recalcula todo (botón Auto-ordenar). */
  force?: boolean
}

export function needsLayout(doc: DiagramDocument): boolean {
  if (doc.type === 'sequence') return false
  return doc.nodes.some((n) => n.x == null || n.y == null)
}

export function routeKeyFor(doc: DiagramDocument, e: DiagramEdge): string {
  const s = doc.nodes.find((n) => n.id === e.source)
  const t = doc.nodes.find((n) => n.id === e.target)
  return `${s?.x ?? 0},${s?.y ?? 0},${s?.collapsed ? 1 : 0}|${t?.x ?? 0},${t?.y ?? 0},${t?.collapsed ? 1 : 0}`
}

const portId = (nodeId: string, rowId: string, side: 'W' | 'E') => `${nodeId}::${rowId}::${side}`

function buildElkNode(n: DiagramNode, doc: DiagramDocument): ElkNode {
  const { width, height } = measureNode(n, doc.type)
  const el: ElkNode = { id: n.id, width, height }
  if (doc.type === 'flow' && n.shape === 'decision') {
    // Puertos dedicados en los 4 vértices del rombo
    const v = (side: 'N' | 'E' | 'S' | 'W', x: number, y: number): ElkPort => ({ id: `${n.id}::${side}`, x, y, width: 1, height: 1, layoutOptions: { 'elk.port.side': ({ N: 'NORTH', E: 'EAST', S: 'SOUTH', W: 'WEST' } as const)[side] } })
    el.ports = [v('N', width / 2, 0), v('E', width, height / 2), v('S', width / 2, height), v('W', 0, height / 2)]
    el.layoutOptions = { 'elk.portConstraints': 'FIXED_POS' }
    return el
  }
  if (usesRows(doc.type)) {
    const ports: ElkPort[] = []
    visibleRows(n).forEach((r, i) => {
      const y = (rowCenterY(n, r.id, doc.type) ?? STRIPE_H + HEADER_H / 2) - 1
      ports.push({ id: portId(n.id, r.id, 'W'), x: -1, y, width: 1, height: 2, layoutOptions: { 'elk.port.side': 'WEST', 'elk.port.index': String(i) } })
      ports.push({ id: portId(n.id, r.id, 'E'), x: width, y, width: 1, height: 2, layoutOptions: { 'elk.port.side': 'EAST', 'elk.port.index': String(i) } })
    })
    el.ports = ports
    // Puertos alineados a cada fila: posición fija (orden fijo implícito)
    el.layoutOptions = { 'elk.portConstraints': 'FIXED_POS' }
  }
  return el
}

/** Ejecuta ELK y devuelve un documento nuevo con posiciones, grupos y rutas. */
export async function layoutDiagram(input: DiagramDocument, opts: LayoutOptions = {}): Promise<DiagramDocument> {
  if (input.type === 'sequence') return input
  const doc: DiagramDocument = structuredClone(input)
  if (opts.force) for (const n of doc.nodes) n.pinned = false
  for (const g of doc.groups) if (opts.force) g.pinned = false

  const lanes = doc.groups.filter((g) => g.kind === 'swimlane')
  const containers = doc.groups.filter((g) => g.kind !== 'swimlane')
  const containerIds = new Set(containers.map((g) => g.id))
  const dir = doc.options?.direction ?? (doc.type === 'class' ? 'UP' : doc.type === 'state' ? 'DOWN' : 'RIGHT')
  const wideLabels = doc.type === 'er' || doc.type === 'deps'

  const elkNodes = new Map<string, ElkNode>()
  for (const g of containers) {
    elkNodes.set(g.id, {
      id: g.id,
      children: [],
      layoutOptions: {
        'elk.padding': `[top=${GROUP_TAB_H + GROUP_PAD},left=${GROUP_PAD},bottom=${GROUP_PAD},right=${GROUP_PAD}]`,
        'elk.algorithm': 'layered',
        'elk.direction': dir,
      },
    })
  }
  const root: ElkNode = {
    id: '__root__',
    children: [],
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': dir,
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.json.shapeCoords': 'ROOT',
      'elk.json.edgeCoords': 'ROOT',
      'elk.spacing.nodeNode': doc.type === 'state' ? '48' : '40',
      'elk.layered.spacing.nodeNodeBetweenLayers': wideLabels ? '136' : '72',
      'elk.layered.spacing.edgeNodeBetweenLayers': '24',
      'elk.spacing.edgeEdge': doc.type === 'state' ? '24' : '12',
      'elk.layered.spacing.edgeEdgeBetweenLayers': doc.type === 'state' ? '24' : '10',
      // Nunca fusionar aristas paralelas: cada relación conserva su trazo
      'elk.layered.mergeEdges': 'false',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
    },
  }
  const parentOf = (id: string | undefined): ElkNode => (id && containerIds.has(id) ? elkNodes.get(id)! : root)
  for (const g of containers) parentOf(g.parentId).children!.push(elkNodes.get(g.id)!)
  for (const n of doc.nodes) parentOf(n.groupId).children!.push(buildElkNode(n, doc))

  const rowNodes = usesRows(doc.type)
  const decisionPorts = decisionPortAssignment(doc, dir)
  const edges: ElkExtendedEdge[] = doc.edges.map((e) => {
    const src = doc.nodes.find((n) => n.id === e.source)
    const tgt = doc.nodes.find((n) => n.id === e.target)
    const sp = rowNodes && e.sourcePort && src && visibleRows(src).some((r) => r.id === e.sourcePort) ? portId(e.source, e.sourcePort, 'E') : e.source
    const tp = rowNodes && e.targetPort && tgt && visibleRows(tgt).some((r) => r.id === e.targetPort) ? portId(e.target, e.targetPort, 'W') : e.target
    const dp = decisionPorts.get(e.id)
    const el: ElkExtendedEdge = { id: e.id, sources: [dp?.source ?? sp], targets: [dp?.target ?? tp] }
    if (e.label && doc.options?.edgeLabels !== 'hidden') {
      // ELK reserva espacio para la píldora (evita encimarla con nodos)
      const anchor = resolveEdgeStyle(doc.type, e).labelAnchor
      el.labels = [{ id: `${e.id}::label`, text: e.label, width: textWidth(e.label, 10.5, true) + 22, height: 22, layoutOptions: { 'elk.edgeLabels.placement': anchor === 'target' ? 'HEAD' : anchor === 'source' ? 'TAIL' : 'CENTER', 'elk.edgeLabels.inline': 'true' } }]
    }
    return el
  })
  root.edges = edges

  const out = await getElk().layout(root)

  // Posiciones absolutas (shapeCoords ROOT)
  const pos = new Map<string, Box>()
  const walk = (n: ElkNode) => {
    if (n.id !== '__root__') pos.set(n.id, { x: n.x ?? 0, y: n.y ?? 0, width: n.width ?? 0, height: n.height ?? 0 })
    n.children?.forEach(walk)
  }
  walk(out)

  const before = new Map(input.nodes.map((n) => [n.id, { x: n.x, y: n.y }]))
  const pinned = doc.nodes.filter((n) => n.pinned && n.x != null && n.y != null)
  for (const n of doc.nodes) {
    if (n.pinned && n.x != null && n.y != null) continue
    const p = pos.get(n.id)
    if (p) {
      n.x = snap(p.x)
      n.y = snap(p.y)
    }
  }
  if (pinned.length) resolveOverlaps(doc, new Set(pinned.map((n) => n.id)))
  if (lanes.length) applySwimlanes(doc, lanes)
  else alignNearlyStraight(doc, dir)

  // Rutas de ELK solo si ningún extremo se movió respecto a ELK
  const outEdges = new Map((out.edges ?? []).map((e) => [e.id, e as ElkExtendedEdge]))
  const moved = new Set(doc.nodes.filter((n) => { const p = pos.get(n.id); return !p || snap(p.x) !== n.x || snap(p.y) !== n.y }).map((n) => n.id))
  for (const e of doc.edges) {
    const ee = outEdges.get(e.id)
    const sec = ee?.sections?.[0]
    // En tarjetas con filas, las aristas sin puerto las enruta el render (lado a lado)
    const portless = rowNodes && (!e.sourcePort || !e.targetPort)
    if (!sec || portless || moved.has(e.source) || moved.has(e.target) || lanes.length) {
      delete e.points
      delete e.routeKey
      delete e.labelAt
      continue
    }
    const lb = ee?.labels?.[0]
    if (lb && lb.x != null && lb.y != null) e.labelAt = { x: Math.round(lb.x + (lb.width ?? 0) / 2), y: Math.round(lb.y + (lb.height ?? 0) / 2) }
    else delete e.labelAt
    const pts: Point[] = [sec.startPoint, ...(sec.bendPoints ?? []), sec.endPoint].map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
    e.points = pts
    e.routeKey = routeKeyFor(doc, e)
  }

  fitGroups(doc)
  // Notas siguen a su objetivo
  for (const note of doc.notes) {
    const t = doc.nodes.find((n) => n.id === note.targetId)
    const b = t && before.get(t.id)
    if (t && b?.x != null && b.y != null) {
      note.x += (t.x ?? 0) - b.x
      note.y += (t.y ?? 0) - b.y
    }
  }
  return doc
}

/** Empuja hacia abajo los nodos libres que se encimen con nodos fijados. */
function resolveOverlaps(doc: DiagramDocument, pinnedIds: Set<string>) {
  const M = 24
  const fixed = doc.nodes.filter((n) => pinnedIds.has(n.id))
  for (const n of doc.nodes) {
    if (pinnedIds.has(n.id)) continue
    for (let iter = 0; iter < 40; iter++) {
      const b = nodeBox(n, doc.type)
      const hit = fixed.find((f) => {
        const fb = nodeBox(f, doc.type)
        return b.x < fb.x + fb.width + M && b.x + b.width + M > fb.x && b.y < fb.y + fb.height + M && b.y + b.height + M > fb.y
      })
      if (!hit) break
      const hb = nodeBox(hit, doc.type)
      n.y = snap(hb.y + hb.height + M)
    }
  }
}

/** Carriles paralelos horizontales: x de ELK, y dentro de la banda del carril. */
function applySwimlanes(doc: DiagramDocument, lanes: DiagramGroup[]) {
  const all = doc.nodes.map((n) => nodeBox(n, doc.type))
  const minX = Math.min(...all.map((b) => b.x))
  const maxX = Math.max(...all.map((b) => b.x + b.width))
  const laneIds = new Set(lanes.map((l) => l.id))
  const bands: { lane: DiagramGroup | null; nodes: DiagramNode[] }[] = lanes.map((l) => ({ lane: l, nodes: doc.nodes.filter((n) => n.groupId === l.id) }))
  const loose = doc.nodes.filter((n) => !n.groupId || !laneIds.has(n.groupId))
  if (loose.length) bands.push({ lane: null, nodes: loose })
  const LABEL_W = 40
  let top = 0
  for (const band of bands) {
    const sorted = [...band.nodes].sort((a, b) => (a.x ?? 0) - (b.x ?? 0))
    const subrowEnd: number[] = []
    const assign = new Map<string, number>()
    for (const n of sorted) {
      const b = nodeBox(n, doc.type)
      let r = subrowEnd.findIndex((end) => end + 24 <= b.x)
      if (r < 0) {
        r = subrowEnd.length
        subrowEnd.push(0)
      }
      subrowEnd[r] = b.x + b.width
      assign.set(n.id, r)
    }
    const rowH = Math.max(48, ...sorted.map((n) => nodeBox(n, doc.type).height)) + 32
    const height = Math.max(1, subrowEnd.length) * rowH + 24
    for (const n of sorted) {
      const b = nodeBox(n, doc.type)
      n.x = snap((n.x ?? 0) + LABEL_W)
      // Todos los nodos de la sub-fila comparten centro vertical exacto (sin escalones)
      const cy = snap(top + 12 + assign.get(n.id)! * rowH + rowH / 2)
      n.y = cy - b.height / 2
    }
    if (band.lane) {
      band.lane.x = minX - 16
      band.lane.y = top
      band.lane.width = maxX - minX + LABEL_W + 48
      band.lane.height = height
    }
    top += height
  }
}

/** Ajusta zonas/cajas a sus hijos (de adentro hacia afuera). Carriles ya calculados. */
export function fitGroups(doc: DiagramDocument) {
  const groups = doc.groups.filter((g) => g.kind !== 'swimlane')
  const depth = (g: DiagramGroup): number => {
    let d = 0
    let p = g.parentId
    while (p && d < 20) {
      d++
      p = doc.groups.find((x) => x.id === p)?.parentId
    }
    return d
  }
  groups.sort((a, b) => depth(b) - depth(a))
  for (const g of groups) {
    const boxes: Box[] = [
      ...doc.nodes.filter((n) => n.groupId === g.id).map((n) => nodeBox(n, doc.type)),
      ...doc.groups.filter((c) => c.parentId === g.id && c.width).map((c) => ({ x: c.x ?? 0, y: c.y ?? 0, width: c.width!, height: c.height! })),
    ]
    if (!boxes.length) {
      g.width ??= 240
      g.height ??= 120
      g.x ??= 0
      g.y ??= 0
      continue
    }
    const x1 = Math.min(...boxes.map((b) => b.x)) - GROUP_PAD
    const y1 = Math.min(...boxes.map((b) => b.y)) - GROUP_PAD - GROUP_TAB_H
    const x2 = Math.max(...boxes.map((b) => b.x + b.width)) + GROUP_PAD
    const y2 = Math.max(...boxes.map((b) => b.y + b.height)) + GROUP_PAD
    g.x = x1
    g.y = y1
    g.width = x2 - x1
    g.height = y2 - y1
  }
}

/**
 * Nodos consecutivos casi alineados (centro a < 10px en el eje cruzado) se alinean exactamente
 * para que su conexión sea recta. Solo nodos libres y tipos sin filas.
 */
function alignNearlyStraight(doc: DiagramDocument, dir: string) {
  if (usesRows(doc.type)) return
  const horizontal = dir === 'RIGHT' || dir === 'LEFT'
  const aligned = new Set<string>()
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  for (const e of doc.edges) {
    const s = byId.get(e.source)
    const t = byId.get(e.target)
    if (!s || !t || s === t || t.pinned || aligned.has(t.id)) continue
    const sb = nodeBox(s, doc.type)
    const tb = nodeBox(t, doc.type)
    if (horizontal) {
      const d = sb.y + sb.height / 2 - (tb.y + tb.height / 2)
      if (d !== 0 && Math.abs(d) < 10) (t.y = (t.y ?? 0) + d, aligned.add(t.id))
    } else {
      const d = sb.x + sb.width / 2 - (tb.x + tb.width / 2)
      if (d !== 0 && Math.abs(d) < 10) (t.x = (t.x ?? 0) + d, aligned.add(t.id))
    }
  }
}

/** Vértices de rombo por orden de modelo: 1.ª salida al frente, 2.ª abajo/derecha, 3.ª arriba/izquierda; entradas por detrás. */
function decisionPortAssignment(doc: DiagramDocument, dir: string): Map<string, { source?: string; target?: string }> {
  const out = new Map<string, { source?: string; target?: string }>()
  if (doc.type !== 'flow') return out
  const down = dir === 'DOWN'
  const order = down ? ['S', 'E', 'W'] : ['E', 'S', 'N']
  const back = down ? 'N' : 'W'
  for (const n of doc.nodes) {
    if (n.shape !== 'decision') continue
    doc.edges.filter((e) => e.source === n.id && e.target !== n.id).forEach((e, i) => out.set(e.id, { ...out.get(e.id), source: `${n.id}::${order[Math.min(i, 2)]}` }))
    doc.edges.filter((e) => e.target === n.id && e.source !== n.id).forEach((e) => out.set(e.id, { ...out.get(e.id), target: `${n.id}::${back}` }))
  }
  return out
}

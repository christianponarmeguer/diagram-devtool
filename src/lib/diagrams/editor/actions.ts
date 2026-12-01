/** Operaciones puras sobre el documento (edición directa). Devuelven un documento nuevo. */
import { contentBounds, nodeBox, snap } from '../layout/geometry'
import { fitGroups } from '../layout/elkLayout'
import type { SelectionItem } from '../store'
import { uid, type DiagramDocument, type DiagramEdge, type DiagramNode, type DiagramRow, type SeqMessageKind } from '../types'

const clone = (d: DiagramDocument): DiagramDocument => structuredClone(d)

/** Nodo nuevo con valores razonables para el tipo. */
export function newNode(doc: DiagramDocument, label = 'Nuevo'): DiagramNode {
  const id = uid('n')
  switch (doc.type) {
    case 'er':
      return { id, label: 'nueva_tabla', kind: 'table', rows: [{ id: uid('r'), name: 'id', type: 'bigint', badges: ['PK'] }] }
    case 'class':
      return { id, label: 'NuevaClase', kind: 'class', rows: [] }
    case 'lineage':
      return { id, label: 'nuevo_paso', kind: 'transform' }
    case 'deps':
      return { id, label: 'nuevo_objeto', kind: 'table' }
    case 'state':
      return { id, label: 'Estado', shape: 'state' }
    case 'architecture':
      return { id, label: 'Servicio', icon: 'service', subtitle: 'tecnología' }
    default:
      return { id, label, shape: 'process' }
  }
}

export function addNodeAt(doc: DiagramDocument, x: number, y: number, partial?: Partial<DiagramNode>, avoid = true): { doc: DiagramDocument; id: string } {
  const d = clone(doc)
  const n: DiagramNode = { ...newNode(d), ...partial, x: snap(x), y: snap(y), pinned: true }
  if (avoid) placeFree(d, n)
  d.nodes.push(n)
  return { doc: d, id: n.id }
}

/** Desplaza `n` hacia abajo hasta que no se encime con otros nodos (margen 16px). */
export function placeFree(doc: DiagramDocument, n: DiagramNode, margin = 16) {
  for (let i = 0; i < 200; i++) {
    const b = nodeBox(n, doc.type)
    const hit = doc.nodes.find((o) => {
      if (o.id === n.id) return false
      const ob = nodeBox(o, doc.type)
      return b.x < ob.x + ob.width + margin && b.x + b.width + margin > ob.x && b.y < ob.y + ob.height + margin && b.y + b.height + margin > ob.y
    })
    if (!hit) return
    const hb = nodeBox(hit, doc.type)
    n.y = snap(hb.y + hb.height + margin + 8)
  }
}

/** Siguiente posición libre a la derecha/abajo de todo el contenido. */
export function freeSpot(doc: DiagramDocument): { x: number; y: number } {
  if (!doc.nodes.length) return { x: 40, y: 40 }
  const b = contentBounds(doc)
  return { x: snap(b.x + b.width + 64), y: snap(b.y) }
}

function edgeFor(source: string, target: string, extra: Partial<DiagramEdge> = {}): DiagramEdge {
  return { id: uid('e'), source, target, ...extra }
}

/** Tab: crea un nodo hijo conectado (a la derecha, o abajo en state). */
export function addChild(doc: DiagramDocument, parentId: string): { doc: DiagramDocument; id: string } | null {
  const p = doc.nodes.find((n) => n.id === parentId)
  if (!p) return null
  const b = nodeBox(p, doc.type)
  const down = doc.type === 'state' || doc.options?.direction === 'DOWN'
  const siblings = doc.edges.filter((e) => e.source === parentId).length
  const x = down ? b.x + siblings * 160 : b.x + b.width + 80
  const y = down ? b.y + b.height + 64 : b.y + siblings * 72
  const r = addNodeAt(doc, x, y, { groupId: p.groupId })
  r.doc.edges.push(edgeFor(parentId, r.id))
  fitGroups(r.doc)
  return r
}

/** Enter: crea un hermano debajo, conectado desde el mismo padre (si lo hay). */
export function addSibling(doc: DiagramDocument, nodeId: string): { doc: DiagramDocument; id: string } | null {
  const n = doc.nodes.find((x) => x.id === nodeId)
  if (!n) return null
  const b = nodeBox(n, doc.type)
  const down = doc.type === 'state' || doc.options?.direction === 'DOWN'
  const r = addNodeAt(doc, down ? b.x + b.width + 48 : b.x, down ? b.y : b.y + b.height + 32, { groupId: n.groupId })
  const parent = doc.edges.find((e) => e.target === nodeId)
  if (parent) r.doc.edges.push(edgeFor(parent.source, r.id))
  fitGroups(r.doc)
  return r
}

export function connect(doc: DiagramDocument, source: string, target: string, sourcePort?: string, targetPort?: string): DiagramDocument {
  if (source === target && !sourcePort) return doc
  if (doc.edges.some((e) => e.source === source && e.target === target && e.sourcePort === sourcePort && e.targetPort === targetPort)) return doc
  const d = clone(doc)
  const extra: Partial<DiagramEdge> = {}
  if (sourcePort) extra.sourcePort = sourcePort
  if (targetPort) extra.targetPort = targetPort
  if (d.type === 'er' && sourcePort) {
    extra.kind = 'fk'
    extra.label = `1:N · ${d.nodes.find((n) => n.id === source)?.rows?.find((r) => r.id === sourcePort)?.name ?? ''}`
  }
  d.edges.push(edgeFor(source, target, extra))
  return d
}

export function deleteSelection(doc: DiagramDocument, sel: SelectionItem[]): DiagramDocument {
  if (!sel.length) return doc
  const d = clone(doc)
  const ids = (k: SelectionItem['kind']) => new Set(sel.filter((s) => s.kind === k).map((s) => s.id))
  const nodes = ids('node')
  const edges = ids('edge')
  const groups = ids('group')
  const notes = ids('note')
  if (d.type === 'sequence' && d.sequence) {
    const s = d.sequence
    s.participants = s.participants.filter((p) => !nodes.has(p.id))
    const alive = new Set(s.participants.map((p) => p.id))
    s.messages = s.messages.filter((m) => !edges.has(m.id) && alive.has(m.from) && alive.has(m.to))
    const msgIds = new Set(s.messages.map((m) => m.id))
    s.fragments = s.fragments.filter((f) => msgIds.has(f.startId) && msgIds.has(f.endId))
  }
  d.nodes = d.nodes.filter((n) => !nodes.has(n.id))
  d.edges = d.edges.filter((e) => !edges.has(e.id) && !nodes.has(e.source) && !nodes.has(e.target))
  for (const n of d.nodes) if (n.groupId && groups.has(n.groupId)) delete n.groupId
  for (const g of d.groups) if (g.parentId && groups.has(g.parentId)) delete g.parentId
  d.groups = d.groups.filter((g) => !groups.has(g.id))
  d.notes = d.notes.filter((n) => !notes.has(n.id) && !(n.targetId && (nodes.has(n.targetId) || edges.has(n.targetId))))
  return d
}

export function setLabel(doc: DiagramDocument, target: { kind: string; id: string; rowId?: string; field?: 'name' | 'type' }, text: string): DiagramDocument {
  const d = clone(doc)
  const value = text.trim()
  switch (target.kind) {
    case 'node': {
      const n = d.nodes.find((x) => x.id === target.id)
      if (n && value) n.label = value
      break
    }
    case 'row': {
      const r = d.nodes.find((x) => x.id === target.id)?.rows?.find((x) => x.id === target.rowId)
      if (r) {
        // "nombre tipo" en una sola edición: la primera palabra es el nombre
        if (target.field === 'type') r.type = value
        else {
          const [name, ...rest] = value.split(/\s+/)
          if (name) r.name = name
          if (rest.length) r.type = rest.join(' ')
        }
      }
      break
    }
    case 'edge': {
      const e = d.edges.find((x) => x.id === target.id)
      if (e) e.label = value || undefined
      break
    }
    case 'group': {
      const g = d.groups.find((x) => x.id === target.id)
      if (g && value) g.label = value
      break
    }
    case 'note': {
      const n = d.notes.find((x) => x.id === target.id)
      if (n) n.text = text
      break
    }
    case 'participant': {
      const p = d.sequence?.participants.find((x) => x.id === target.id)
      if (p && value) p.label = value
      break
    }
    case 'message': {
      const m = d.sequence?.messages.find((x) => x.id === target.id)
      if (m) m.label = value
      break
    }
  }
  return d
}

export function updateEdge(doc: DiagramDocument, id: string, patch: Partial<DiagramEdge>): DiagramDocument {
  const d = clone(doc)
  const e = d.edges.find((x) => x.id === id)
  if (e) Object.assign(e, patch)
  return d
}

export function setMessageKind(doc: DiagramDocument, id: string, kind: SeqMessageKind): DiagramDocument {
  const d = clone(doc)
  const m = d.sequence?.messages.find((x) => x.id === id)
  if (m) m.kind = kind
  return d
}

export function toggleCollapse(doc: DiagramDocument, id: string): DiagramDocument {
  const d = clone(doc)
  const n = d.nodes.find((x) => x.id === id)
  if (n) n.collapsed = !n.collapsed
  return d
}

export function addRow(doc: DiagramDocument, nodeId: string, row?: Partial<DiagramRow>): DiagramDocument {
  const d = clone(doc)
  const n = d.nodes.find((x) => x.id === nodeId)
  if (n) (n.rows ??= []).push({ id: uid('r'), name: 'columna', type: d.type === 'class' ? 'void' : 'text', ...(d.type === 'class' ? { section: 'attributes', visibility: '+' } : {}), ...row })
  return d
}

export function addNote(doc: DiagramDocument, targetId?: string): { doc: DiagramDocument; id: string } {
  const d = clone(doc)
  const t = targetId ? d.nodes.find((n) => n.id === targetId) : undefined
  const b = t ? nodeBox(t, d.type) : null
  const spot = b ? { x: b.x + b.width + 48, y: b.y - 56 } : freeSpot(d)
  const id = uid('note')
  d.notes.push({ id, text: 'Nota técnica', x: snap(spot.x), y: snap(spot.y), width: 180, targetId })
  return { doc: d, id }
}

/** Agrupa los nodos seleccionados en una caja (o crea una vacía). */
export function addGroup(doc: DiagramDocument, nodeIds: string[]): { doc: DiagramDocument; id: string } {
  const d = clone(doc)
  const id = uid('g')
  const kind = d.type === 'architecture' ? 'zone' : d.type === 'flow' ? 'box' : 'box'
  const spot = freeSpot(d)
  d.groups.push({ id, label: kind === 'zone' ? 'Zona' : 'Grupo', kind, x: spot.x, y: spot.y, width: 240, height: 140, pinned: true })
  for (const n of d.nodes) if (nodeIds.includes(n.id)) n.groupId = id
  fitGroups(d)
  return { doc: d, id }
}

export function addParticipant(doc: DiagramDocument): { doc: DiagramDocument; id: string } {
  const d = clone(doc)
  const id = uid('p')
  d.sequence ??= { participants: [], messages: [], fragments: [] }
  d.sequence.participants.push({ id, label: `Participante ${d.sequence.participants.length + 1}` })
  return { doc: d, id }
}

export function addMessage(doc: DiagramDocument, from?: string): { doc: DiagramDocument; id: string } | null {
  const s = doc.sequence
  if (!s || s.participants.length < 1) return null
  const d = clone(doc)
  const ps = d.sequence!.participants
  const fromIdx = Math.max(0, ps.findIndex((p) => p.id === from))
  const toIdx = ps.length > 1 ? (fromIdx + 1) % ps.length : fromIdx
  const id = uid('m')
  d.sequence!.messages.push({ id, from: ps[fromIdx].id, to: ps[toIdx].id, label: 'mensaje', kind: fromIdx === toIdx ? 'self' : 'sync' })
  return { doc: d, id }
}

/** Mueve nodos (y marca pinned). */
export function moveNodes(doc: DiagramDocument, positions: Map<string, { x: number; y: number }>): DiagramDocument {
  const d = clone(doc)
  for (const n of d.nodes) {
    const p = positions.get(n.id)
    if (p) {
      n.x = p.x
      n.y = p.y
      n.pinned = true
      // Carriles: el nodo pertenece al carril que contiene su centro
      const b = nodeBox(n, d.type)
      const cx = b.x + b.width / 2
      const cy = b.y + b.height / 2
      const lane = d.groups.find((g) => g.kind === 'swimlane' && g.width && g.height && cx >= (g.x ?? 0) && cx <= (g.x ?? 0) + g.width && cy >= (g.y ?? 0) && cy <= (g.y ?? 0) + g.height)
      if (lane) n.groupId = lane.id
    }
  }
  fitGroups(d)
  return d
}

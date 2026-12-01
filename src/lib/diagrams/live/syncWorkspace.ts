/**
 * Modo vivo: construye y sincroniza diagramas desde un snapshot del workspace de DevTool.
 * Sincronización NO destructiva: conserva posiciones, `pinned`, notas, grupos y estilos manuales;
 * lo que ya no existe se marca `ref.stale = true` (no se borra).
 *
 * El snapshot es un contrato de datos (no importa useWorkspaceStore): DevTool lo arma desde su store
 * con los mismos formatos que su API (ErGraphOut, grafo de dependencias, componentes).
 */
import type { DiagramDocument, DiagramEdge, DiagramNode, DiagramRow, DiagramType, LiveConfig } from '../types'
import { DIAGRAM_SCHEMA_VERSION } from '../types'

// ── Contrato del snapshot (formas de la API de DevTool) ────────────────────
export interface WsComponent {
  id: string
  name: string
  /** TABLE | VIEW | FUNCTION | TRIGGER | FILE (u otro) */
  kind: string
  schema?: string | null
  file?: string | null
  line?: number | null
  lock?: { user: string } | null
  status?: string
}

export interface WsErColumn {
  name: string
  type: string
  pk: boolean
  fk: boolean | { table: string; columns: string[] } | null
  nullable: boolean
  unique?: boolean
  comment?: string | null
  spatial?: { kind?: string; geometry_type?: string | null; srid?: number | null } | null
  from?: { relation: string; column: string }[]
}

/** ErGraphOut: aristas FK con source = tabla referenciada, target = tabla con la FK. */
export interface WsErGraph {
  nodes: { id: string; data: { name: string; schema?: string | null; kind: 'table' | 'view'; materialized?: boolean; columns: WsErColumn[] } }[]
  edges: { id: string; source: string; target: string; label?: string; data?: { columns?: string[]; ref_columns?: string[]; cardinality?: '1:1' | '1:N' } }[]
  flows: { id: string; source: string; target: string; data: { columns: string[] } }[]
}

/** Grafo de dependencias: source depende de target (fk, reads, calls, trigger_on, imports…). */
export interface WsDependency {
  source: string
  target: string
  kind?: string
  detail?: string
}

export interface WsClass {
  id: string
  name: string
  kind?: 'class' | 'interface' | 'abstract' | 'enum'
  componentId?: string
  file?: string
  line?: number
  attributes: { name: string; type?: string; visibility?: '+' | '-' | '#' | '~' }[]
  methods: { name: string; type?: string; visibility?: '+' | '-' | '#' | '~' }[]
  extends?: string[]
  implements?: string[]
}

export interface WorkspaceSnapshot {
  components: WsComponent[]
  er?: WsErGraph
  dependencies?: WsDependency[]
  classes?: WsClass[]
}

export interface PickerItem {
  id: string
  name: string
  kind: string
  schema?: string | null
}

const DEP_LABEL: Record<string, string> = {
  fk: 'llave foránea', reads: 'lee', writes: 'escribe', uses: 'usa', calls: 'llama', executes: 'ejecuta',
  trigger_on: 'se dispara en', imports: 'importa', package: 'paquete',
}

const SPATIAL_RE = /^(geometry|geography)\b(?:\s*\(\s*(\w+)\s*(?:,\s*(\d+))?\s*\))?/i

// ── Universo por tipo (todo lo que el snapshot ofrece) ─────────────────────
interface Universe {
  nodes: Map<string, DiagramNode>
  edges: DiagramEdge[]
}

function erRows(cols: WsErColumn[]): DiagramRow[] {
  return cols.map((c) => {
    const badges: DiagramRow['badges'] = []
    if (c.pk) badges.push('PK')
    if (c.fk) badges.push('FK')
    if (c.unique && !c.pk) badges.push('UQ')
    if (!c.nullable && !c.pk) badges.push('NN')
    const m = c.type.match(SPATIAL_RE)
    const spatial = c.spatial
      ? { srid: c.spatial.srid ?? undefined, geometry: c.spatial.geometry_type ?? undefined }
      : m
        ? { srid: m[3] ? Number(m[3]) : m[1].toLowerCase() === 'geography' ? 4326 : undefined, geometry: m[2] }
        : undefined
    return { id: c.name, name: c.name, type: c.type, badges, ...(spatial ? { spatial } : {}), ...(c.comment ? { note: c.comment } : {}) }
  })
}

function universe(type: DiagramType, snap: WorkspaceSnapshot): Universe {
  const comp = new Map(snap.components.map((c) => [c.id, c]))
  const ref = (id: string) => {
    const c = comp.get(id)
    return { componentId: id, name: c?.name, ...(c?.file ? { file: c.file } : {}), ...(c?.line ? { line: c.line } : {}) }
  }
  const lock = (id: string) => comp.get(id)?.lock ?? null
  const nodes = new Map<string, DiagramNode>()
  const edges: DiagramEdge[] = []
  if (type === 'er' || type === 'lineage') {
    for (const n of snap.er?.nodes ?? []) {
      nodes.set(n.id, {
        id: n.id,
        label: n.data.name,
        kind: type === 'er' ? (n.data.kind === 'view' ? (n.data.materialized ? 'matview' : 'view') : 'table') : n.data.kind === 'view' ? 'target' : 'source',
        subtitle: type === 'lineage' ? (n.data.kind === 'view' ? 'Vista' : 'Tabla') : undefined,
        schema: n.data.schema ?? undefined,
        rows: erRows(n.data.columns),
        ref: ref(n.id),
        lock: lock(n.id),
        live: true,
      })
    }
    if (type === 'er') {
      for (const e of snap.er?.edges ?? []) {
        // DevTool: source = referenciada (padre), target = hija con la FK → aquí hija → padre
        const child = nodes.get(e.target)
        const fkCols = e.data?.columns ?? []
        const refCols = e.data?.ref_columns ?? []
        const fkRows = child?.rows?.filter((r) => fkCols.includes(r.name)) ?? []
        const optional = fkRows.some((r) => !r.badges?.includes('NN') && !r.badges?.includes('PK'))
        const card = e.data?.cardinality ?? (fkRows.length && fkRows.every((r) => r.badges?.includes('PK') || r.badges?.includes('UQ')) ? '1:1' : '1:N')
        edges.push({
          id: `live:fk:${e.id}`,
          source: e.target,
          target: e.source,
          sourcePort: fkCols[0],
          targetPort: refCols[0],
          label: `${card} · ${fkCols.join(', ')}`,
          kind: 'fk',
          pattern: optional ? 'dashed' : 'solid',
          live: true,
        })
      }
      for (const f of snap.er?.flows ?? []) {
        edges.push({ id: `live:flow:${f.id}`, source: f.source, target: f.target, kind: 'flow', arrowStart: 'none', arrowEnd: 'chevron', pattern: 'dashed', live: true })
      }
    } else {
      // Linaje por columna: vista.col.from[] → origen.col
      const byName = new Map([...nodes.values()].map((n) => [n.label.toLowerCase(), n.id]))
      for (const n of snap.er?.nodes ?? []) {
        for (const c of n.data.columns) {
          for (const fr of c.from ?? []) {
            const rel = fr.relation.toLowerCase()
            const src = byName.get(rel) ?? byName.get(rel.split('.').pop() ?? rel)
            if (!src || src === n.id) continue
            edges.push({ id: `live:col:${src}.${fr.column}->${n.id}.${c.name}`, source: src, target: n.id, sourcePort: fr.column, targetPort: c.name, live: true })
          }
        }
      }
    }
  } else if (type === 'deps') {
    const kindOf = (k: string) => ({ TABLE: 'table', VIEW: 'view', FUNCTION: 'function', TRIGGER: 'trigger', FILE: 'file' })[k.toUpperCase()] ?? 'file'
    for (const c of snap.components) {
      nodes.set(c.id, { id: c.id, label: c.name, kind: kindOf(c.kind), ref: ref(c.id), lock: lock(c.id), live: true })
    }
    for (const d of snap.dependencies ?? []) {
      if (!nodes.has(d.source) || !nodes.has(d.target)) continue
      edges.push({
        id: `live:dep:${d.source}->${d.target}:${d.kind ?? ''}`,
        source: d.source,
        target: d.target,
        label: d.kind ? DEP_LABEL[d.kind] ?? d.kind : undefined,
        pattern: d.kind === 'reads' || d.kind === 'uses' ? 'dashed' : 'solid',
        live: true,
      })
    }
  } else if (type === 'class') {
    for (const c of snap.classes ?? []) {
      nodes.set(c.id, {
        id: c.id,
        label: c.name,
        kind: c.kind ?? 'class',
        rows: [
          ...c.attributes.map((a, i) => ({ id: `a${i}:${a.name}`, name: a.name, type: a.type, visibility: a.visibility, section: 'attributes' as const })),
          ...c.methods.map((m, i) => ({ id: `m${i}:${m.name}`, name: m.name, type: m.type, visibility: m.visibility, section: 'methods' as const })),
        ],
        ref: { componentId: c.componentId ?? c.id, name: c.name, file: c.file, line: c.line },
        lock: c.componentId ? lock(c.componentId) : null,
        live: true,
      })
    }
    const byName = new Map((snap.classes ?? []).map((c) => [c.name, c.id]))
    for (const c of snap.classes ?? []) {
      for (const p of c.extends ?? []) {
        const t = byName.get(p)
        if (t) edges.push({ id: `live:inh:${c.id}->${t}`, source: c.id, target: t, kind: 'inherit', live: true })
      }
      for (const p of c.implements ?? []) {
        const t = byName.get(p)
        if (t) edges.push({ id: `live:impl:${c.id}->${t}`, source: c.id, target: t, kind: 'implement', live: true })
      }
    }
  }
  return { nodes, edges }
}

/** Ítems elegibles en LivePickerModal para un tipo. */
export function pickerItems(type: DiagramType, snap: WorkspaceSnapshot): PickerItem[] {
  const u = universe(type, snap)
  const comp = new Map(snap.components.map((c) => [c.id, c]))
  return [...u.nodes.values()].map((n) => ({ id: n.id, name: n.label, kind: n.kind ?? '', schema: n.schema ?? comp.get(n.id)?.schema ?? null })).sort((a, b) => a.name.localeCompare(b.name))
}

/** Cierre de la selección por profundidad y dirección (upstream = de qué depende). */
export function liveClosure(edges: { source: string; target: string }[], selection: string[], depth: number, direction: LiveConfig['direction']): Set<string> {
  // En todos los tipos, source "usa/depende de" target, o fluye hacia target: tratamos ambos sentidos
  const fwd = new Map<string, string[]>()
  const back = new Map<string, string[]>()
  for (const e of edges) {
    ;(fwd.get(e.source) ?? fwd.set(e.source, []).get(e.source)!).push(e.target)
    ;(back.get(e.target) ?? back.set(e.target, []).get(e.target)!).push(e.source)
  }
  const out = new Set(selection)
  const maxD = depth < 0 ? Infinity : depth
  const walk = (adj: Map<string, string[]>) => {
    let frontier = [...selection]
    const seen = new Set(selection)
    for (let d = 0; d < maxD && frontier.length; d++) {
      const next: string[] = []
      for (const id of frontier)
        for (const t of adj.get(id) ?? [])
          if (!seen.has(t)) {
            seen.add(t)
            out.add(t)
            next.push(t)
          }
      frontier = next
    }
  }
  if (direction !== 'downstream') walk(fwd)
  if (direction !== 'upstream') walk(back)
  return out
}

/** Sentido de dependencia normalizado para el cierre (source depende de target). */
function dependencyEdges(type: DiagramType, edges: DiagramEdge[]) {
  // er: hija → padre (depende de); lineage/flujo: origen → destino (el destino depende del origen)
  return edges.map((e) => (type === 'lineage' || e.kind === 'flow' ? { source: e.target, target: e.source } : { source: e.source, target: e.target }))
}

export function buildLiveDocument(type: DiagramType, snap: WorkspaceSnapshot, config: Omit<LiveConfig, 'enabled'>, title?: string): DiagramDocument {
  const doc: DiagramDocument = {
    version: DIAGRAM_SCHEMA_VERSION,
    type,
    title: title ?? `${({ er: 'ER', lineage: 'Linaje', deps: 'Dependencias', class: 'Clases' } as Record<string, string>)[type] ?? type} · vivo`,
    nodes: [],
    edges: [],
    groups: [],
    notes: [],
    live: { enabled: true, ...config },
  }
  return syncLiveDocument(doc, snap).doc
}

export interface SyncReport {
  added: string[]
  stale: string[]
  updated: string[]
}

/**
 * Aplica el snapshot al documento vivo. Conserva x/y/pinned/collapsed, notas, grupos,
 * aristas manuales y estilos manuales (patrón/geometría/puntas) de las aristas vivas.
 */
export function syncLiveDocument(input: DiagramDocument, snap: WorkspaceSnapshot): { doc: DiagramDocument; report: SyncReport } {
  const doc: DiagramDocument = structuredClone(input)
  const report: SyncReport = { added: [], stale: [], updated: [] }
  if (!doc.live?.enabled) return { doc, report }
  const u = universe(doc.type, snap)
  const keep = liveClosure(dependencyEdges(doc.type, u.edges), doc.live.selection.filter((id) => u.nodes.has(id)), doc.live.depth, doc.live.direction)

  const existing = new Map(doc.nodes.map((n) => [n.id, n]))
  // Actualiza / marca obsoletos
  for (const n of doc.nodes) {
    if (!n.live && !n.ref?.componentId) continue
    const fresh = u.nodes.get(n.id)
    if (!fresh) {
      if (!n.ref?.stale) report.stale.push(n.id)
      n.ref = { ...(n.ref ?? {}), stale: true }
      continue
    }
    const before = JSON.stringify([n.label, n.kind, n.rows, n.lock, n.schema])
    n.label = fresh.label
    n.kind = fresh.kind
    n.subtitle = fresh.subtitle ?? n.subtitle
    n.schema = fresh.schema
    n.rows = fresh.rows
    n.lock = fresh.lock
    n.ref = { ...fresh.ref, stale: false }
    if (before !== JSON.stringify([n.label, n.kind, n.rows, n.lock, n.schema])) report.updated.push(n.id)
  }
  // Nuevos dentro del cierre
  for (const id of keep) {
    if (existing.has(id)) continue
    const fresh = u.nodes.get(id)
    if (!fresh) continue
    doc.nodes.push(structuredClone(fresh))
    report.added.push(id)
  }
  // Aristas vivas: recalculadas; estilos manuales conservados por id
  const present = new Set(doc.nodes.map((n) => n.id))
  const prevLive = new Map(doc.edges.filter((e) => e.live).map((e) => [e.id, e]))
  const manual = doc.edges.filter((e) => !e.live)
  const liveEdges: DiagramEdge[] = []
  for (const e of u.edges) {
    if (!present.has(e.source) || !present.has(e.target)) continue
    const prev = prevLive.get(e.id)
    liveEdges.push(prev ? { ...e, pattern: prev.pattern ?? e.pattern, geometry: prev.geometry, arrowStart: prev.arrowStart ?? e.arrowStart, arrowEnd: prev.arrowEnd ?? e.arrowEnd, labelAnchor: prev.labelAnchor, points: prev.points, routeKey: prev.routeKey } : e)
    prevLive.delete(e.id)
  }
  // Aristas vivas que desaparecieron pero tocan nodos obsoletos: se conservan marcadas
  for (const e of prevLive.values()) {
    const s = doc.nodes.find((n) => n.id === e.source)
    const t = doc.nodes.find((n) => n.id === e.target)
    if (s?.ref?.stale || t?.ref?.stale) liveEdges.push({ ...e, stale: true })
  }
  for (const e of liveEdges) for (const k of Object.keys(e) as (keyof DiagramEdge)[]) if (e[k] === undefined) delete e[k]
  doc.edges = [...liveEdges, ...manual.filter((e) => present.has(e.source) && present.has(e.target))]
  doc.live = { ...doc.live, syncedAt: new Date().toISOString() }
  return { doc, report }
}

/**
 * Cambio explícito de selección desde LivePickerModal: quita los nodos vivos que quedan fuera
 * del nuevo cierre (salvo los fijados a mano) y sincroniza. Notas y grupos se conservan.
 */
export function applyLiveSelection(input: DiagramDocument, snap: WorkspaceSnapshot, config: Omit<LiveConfig, 'enabled'>): DiagramDocument {
  const doc: DiagramDocument = { ...structuredClone(input), live: { ...input.live, enabled: true, ...config } }
  const u = universe(doc.type, snap)
  const keep = liveClosure(dependencyEdges(doc.type, u.edges), config.selection.filter((id) => u.nodes.has(id)), config.depth, config.direction)
  doc.nodes = doc.nodes.filter((n) => !n.live || keep.has(n.id) || n.pinned)
  const ids = new Set(doc.nodes.map((n) => n.id))
  doc.edges = doc.edges.filter((e) => ids.has(e.source) && ids.has(e.target))
  doc.notes = doc.notes.filter((n) => !n.targetId || ids.has(n.targetId) || doc.edges.some((e) => e.id === n.targetId) || doc.groups.some((g) => g.id === n.targetId))
  return syncLiveDocument(doc, snap).doc
}

/**
 * @devtool/diagrams v1 · Esquema unificado DiagramDocument.
 * Se persiste como JSON (DiagramOut.source con kind = 'dt-diagram', o bloque ```dt-diagram).
 */

export const DIAGRAM_SCHEMA_VERSION = 1 as const

export type DiagramType = 'er' | 'class' | 'lineage' | 'deps' | 'flow' | 'state' | 'architecture' | 'sequence'

export const DIAGRAM_TYPES: DiagramType[] = ['er', 'class', 'lineage', 'deps', 'flow', 'state', 'architecture', 'sequence']

/** Tipos que admiten modo vivo (subconjunto del workspace). */
export const LIVE_TYPES: DiagramType[] = ['er', 'lineage', 'deps', 'class']

// ── Aristas ────────────────────────────────────────────────────────────────
export type EdgeGeometry = 'orthogonal' | 'bezier' | 'straight'
export type EdgePattern = 'solid' | 'dashed' | 'dotted'
export type ArrowHead = 'none' | 'chevron' | 'crowsfoot' | 'one' | 'triangle-hollow' | 'triangle-filled'
export type LabelAnchor = 'target' | 'center' | 'source'
export type PortSide = 'left' | 'right' | 'top' | 'bottom'

export interface Point {
  x: number
  y: number
}

export interface DiagramEdge {
  id: string
  source: string
  target: string
  /** Id de fila (DiagramRow.id) en el nodo origen; sin él la arista sale del nodo. */
  sourcePort?: string
  targetPort?: string
  label?: string
  pattern?: EdgePattern
  geometry?: EdgeGeometry
  arrowStart?: ArrowHead
  arrowEnd?: ArrowHead
  labelAnchor?: LabelAnchor
  /** Semántica opcional (herencia, FK opcional, flujo de vista…). */
  kind?: 'fk' | 'flow' | 'inherit' | 'implement' | 'association' | 'dependency' | 'transition' | 'call'
  /** Generada por el modo vivo (se recalcula al sincronizar; el estilo manual se conserva). */
  live?: boolean
  stale?: boolean
  /** Ruta calculada por ELK y clave de posiciones con que se calculó. */
  points?: Point[]
  routeKey?: string
  /** Centro de la etiqueta calculado por ELK (válido con la misma routeKey). */
  labelAt?: Point
}

// ── Nodos ──────────────────────────────────────────────────────────────────
export type RowBadge = 'PK' | 'FK' | 'UQ' | 'NN'

export interface DiagramRow {
  id: string
  name: string
  type?: string
  badges?: RowBadge[]
  /** Columna espacial PostGIS. */
  spatial?: { srid?: number; geometry?: string }
  /** Solo `class`: sección de la fila. */
  section?: 'attributes' | 'methods'
  visibility?: '+' | '-' | '#' | '~'
  note?: string
}

export interface NodeRef {
  componentId?: string
  name?: string
  file?: string
  line?: number
  /** El componente referenciado ya no existe en el workspace. */
  stale?: boolean
}

export type NodeShape =
  | 'card'
  | 'terminal'
  | 'process'
  | 'decision'
  | 'io'
  | 'initial'
  | 'final'
  | 'state'
  | 'choice'

export type ArchIcon = 'api' | 'database' | 'cache' | 'user' | 'queue' | 'service' | 'external' | 'storage'

/**
 * `kind` por tipo de diagrama:
 * - er: table | view | matview
 * - class: class | interface | abstract | enum
 * - lineage: source | transform | target
 * - deps: table | view | trigger | function | file | class
 * - architecture: ArchIcon
 */
export interface DiagramNode {
  id: string
  label: string
  kind?: string
  shape?: NodeShape
  subtitle?: string
  schema?: string
  rows?: DiagramRow[]
  /** er/class: mostrar solo filas PK/FK. */
  collapsed?: boolean
  icon?: ArchIcon
  x?: number
  y?: number
  width?: number
  height?: number
  /** Posición fijada a mano: el auto-layout la respeta. */
  pinned?: boolean
  groupId?: string
  ref?: NodeRef
  /** Bloqueo en tiempo real (modo vivo). */
  lock?: { user: string } | null
  status?: 'ok' | 'editing' | 'review' | 'changes'
  live?: boolean
}

export interface DiagramGroup {
  id: string
  label: string
  kind: 'zone' | 'swimlane' | 'box'
  parentId?: string
  x?: number
  y?: number
  width?: number
  height?: number
  pinned?: boolean
}

export interface DiagramNote {
  id: string
  text: string
  x: number
  y: number
  width?: number
  /** Nodo, grupo o arista a la que apunta (línea punteada 2 3). */
  targetId?: string
}

// ── Secuencia ──────────────────────────────────────────────────────────────
export type SeqMessageKind = 'sync' | 'async' | 'return' | 'self'

export interface SeqParticipant {
  id: string
  label: string
  kind?: 'actor' | 'service' | 'database' | 'queue'
}

export interface SeqMessage {
  id: string
  from: string
  to: string
  label?: string
  kind: SeqMessageKind
  /** Fuerza activar el destino / desactivar el origen (por omisión: sync activa, return desactiva). */
  activate?: boolean
  deactivate?: boolean
}

export interface SeqFragment {
  id: string
  kind: 'alt' | 'opt' | 'loop' | 'par'
  label?: string
  /** Primer y último mensaje (inclusive) cubiertos. */
  startId: string
  endId: string
  /** alt/par: secciones adicionales (else / and) que inician en un mensaje. */
  branches?: { label?: string; startId: string }[]
}

export interface SequenceSection {
  participants: SeqParticipant[]
  messages: SeqMessage[]
  fragments: SeqFragment[]
}

// ── Modo vivo ──────────────────────────────────────────────────────────────
export interface LiveConfig {
  enabled: boolean
  /** Ids de componentes elegidos en LivePickerModal. */
  selection: string[]
  /** Niveles de relación a incluir: 0 = solo elegidos, -1 = todas. */
  depth: number
  direction: 'both' | 'upstream' | 'downstream'
  showLocks?: boolean
  syncedAt?: string
}

export interface DiagramOptions {
  direction?: 'RIGHT' | 'DOWN' | 'UP'
  /** Etiquetas de arista: posición por omisión u ocultas. */
  edgeLabels?: 'default' | 'hidden'
}

export interface DiagramDocument {
  version: typeof DIAGRAM_SCHEMA_VERSION
  type: DiagramType
  title: string
  nodes: DiagramNode[]
  edges: DiagramEdge[]
  groups: DiagramGroup[]
  notes: DiagramNote[]
  sequence?: SequenceSection
  live?: LiveConfig
  options?: DiagramOptions
  meta?: { updatedAt?: string; updatedBy?: string; migratedFrom?: 'mermaid' }
}

// ── Defaults por tipo (catálogo oficial de líneas) ─────────────────────────
export interface EdgeDefaults {
  geometry: EdgeGeometry
  pattern: EdgePattern
  arrowStart: ArrowHead
  arrowEnd: ArrowHead
  labelAnchor: LabelAnchor
}

export const EDGE_DEFAULTS: Record<DiagramType, EdgeDefaults> = {
  er: { geometry: 'orthogonal', pattern: 'solid', arrowStart: 'crowsfoot', arrowEnd: 'one', labelAnchor: 'target' },
  class: { geometry: 'orthogonal', pattern: 'solid', arrowStart: 'none', arrowEnd: 'chevron', labelAnchor: 'center' },
  lineage: { geometry: 'bezier', pattern: 'solid', arrowStart: 'none', arrowEnd: 'chevron', labelAnchor: 'center' },
  deps: { geometry: 'bezier', pattern: 'solid', arrowStart: 'none', arrowEnd: 'chevron', labelAnchor: 'target' },
  flow: { geometry: 'orthogonal', pattern: 'solid', arrowStart: 'none', arrowEnd: 'chevron', labelAnchor: 'center' },
  state: { geometry: 'orthogonal', pattern: 'solid', arrowStart: 'none', arrowEnd: 'chevron', labelAnchor: 'center' },
  architecture: { geometry: 'orthogonal', pattern: 'solid', arrowStart: 'none', arrowEnd: 'chevron', labelAnchor: 'center' },
  sequence: { geometry: 'straight', pattern: 'solid', arrowStart: 'none', arrowEnd: 'chevron', labelAnchor: 'center' },
}

/** Estilo efectivo de una arista (defaults del tipo + semántica + overrides). */
export function resolveEdgeStyle(type: DiagramType, e: DiagramEdge): EdgeDefaults {
  const d = { ...EDGE_DEFAULTS[type] }
  if (e.kind === 'inherit') {
    d.arrowEnd = 'triangle-hollow'
    d.arrowStart = 'none'
  }
  if (e.kind === 'implement') {
    d.arrowEnd = 'triangle-hollow'
    d.arrowStart = 'none'
    d.pattern = 'dashed'
  }
  return {
    geometry: e.geometry ?? d.geometry,
    pattern: e.pattern ?? d.pattern,
    arrowStart: e.arrowStart ?? d.arrowStart,
    arrowEnd: e.arrowEnd ?? d.arrowEnd,
    labelAnchor: e.labelAnchor ?? d.labelAnchor,
  }
}

export function emptyDocument(type: DiagramType, title = 'Diagrama'): DiagramDocument {
  return {
    version: DIAGRAM_SCHEMA_VERSION,
    type,
    title,
    nodes: [],
    edges: [],
    groups: [],
    notes: [],
    ...(type === 'sequence' ? { sequence: { participants: [], messages: [], fragments: [] } } : {}),
  }
}

/** Valida y normaliza un JSON entrante. Lanza Error con motivo legible. */
export function parseDiagramDocument(input: unknown): DiagramDocument {
  const raw = typeof input === 'string' ? (JSON.parse(input) as unknown) : input
  if (!raw || typeof raw !== 'object') throw new Error('El diagrama no es un objeto JSON')
  const o = raw as Partial<DiagramDocument>
  if (o.version !== DIAGRAM_SCHEMA_VERSION) throw new Error(`Versión de esquema no soportada: ${String(o.version)}`)
  if (!o.type || !DIAGRAM_TYPES.includes(o.type)) throw new Error(`Tipo de diagrama desconocido: ${String(o.type)}`)
  const doc: DiagramDocument = {
    ...emptyDocument(o.type, o.title ?? 'Diagrama'),
    ...o,
    nodes: Array.isArray(o.nodes) ? o.nodes : [],
    edges: Array.isArray(o.edges) ? o.edges : [],
    groups: Array.isArray(o.groups) ? o.groups : [],
    notes: Array.isArray(o.notes) ? o.notes : [],
  } as DiagramDocument
  const ids = new Set(doc.nodes.map((n) => n.id))
  doc.edges = doc.edges.filter((e) => ids.has(e.source) && ids.has(e.target))
  if (doc.type === 'sequence') {
    doc.sequence = {
      participants: doc.sequence?.participants ?? [],
      messages: doc.sequence?.messages ?? [],
      fragments: doc.sequence?.fragments ?? [],
    }
  }
  return doc
}

/** Serializa sin datos derivados de ruta (se recalculan) para diffs limpios. */
export function serializeDiagram(doc: DiagramDocument, pretty = true): string {
  const clean: DiagramDocument = {
    ...doc,
    edges: doc.edges.map(({ points: _p, routeKey: _k, labelAt: _l, ...rest }) => rest),
  }
  return JSON.stringify(clean, null, pretty ? 2 : 0)
}

let seq = 0
export function uid(prefix = 'n'): string {
  seq = (seq + 1) % 1_000_000
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

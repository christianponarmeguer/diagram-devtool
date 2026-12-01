import { StrictMode, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import '@fontsource/jetbrains-mono/700.css'
import '../styles/tokens.css'
import './samples.css'
import {
  DIAGRAM_TYPES, StaticDiagramContent, TEMPLATE_LABEL, TEMPLATE_DESCRIPTION, THEMES, createTemplate, exportBounds, layoutDiagram,
  type DiagramDocument, type DiagramEdge, type DiagramNode, type DiagramType, type ThemeName, type TokenKey,
} from '../lib/diagrams'
import { EdgeLayer, MarkerDefs } from '../lib/diagrams/render/EdgeLayer'
import { NodeView } from '../lib/diagrams/render/StaticDiagram'
import { GroupLayer } from '../lib/diagrams/render/GroupLayer'
import { nodeBox } from '../lib/diagrams/layout/geometry'
import { traceFrom } from '../lib/diagrams/render/tracing'

let uidN = 0
const nextUid = () => `s${++uidN}`

const doc = (type: DiagramType, nodes: DiagramNode[], edges: DiagramEdge[] = [], extra: Partial<DiagramDocument> = {}): DiagramDocument => ({ version: 1, type, title: 'muestra', nodes, edges, groups: [], notes: [], ...extra })

function Svg({ d, pad = 16, uid }: { d: DiagramDocument; pad?: number; uid?: string }) {
  const b = exportBounds(d)
  return (
    <svg className="d" xmlns="http://www.w3.org/2000/svg" viewBox={`${b.x - pad} ${b.y - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`} width={b.width + 2 * pad} height={b.height + 2 * pad}>
      <StaticDiagramContent doc={d} uid={uid ?? nextUid()} showLocks />
    </svg>
  )
}

/** Render con Path Tracing activo desde `from`. */
function TracedSvg({ d, from, pad = 16 }: { d: DiagramDocument; from: string; pad?: number }) {
  const uid = nextUid()
  const b = exportBounds(d)
  const trace = traceFrom(d, { kind: 'node', id: from })
  return (
    <svg className="d dt-diagram" viewBox={`${b.x - pad} ${b.y - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`} width={b.width + 2 * pad} height={b.height + 2 * pad} style={{ background: 'transparent', border: 0 }}>
      <defs><MarkerDefs uid={uid} /></defs>
      <GroupLayer groups={d.groups} selected={new Set()} dim={false} editMode={false} />
      <EdgeLayer doc={d} uid={uid} trace={trace} selected={new Set()} animateTrace={false} editMode={false} part="lines" />
      {d.nodes.map((n) => {
        const box = nodeBox(n, d.type)
        const t = trace?.nodes.has(n.id)
        return (
          <g key={n.id} className={t ? '' : 'dt-dim'} transform={`translate(${box.x},${box.y})`}>
            <NodeView node={n} type={d.type} box={box} uid={uid} selected={n.id === from} traced={!!t} editMode={false} showLocks />
          </g>
        )
      })}
      <EdgeLayer doc={d} uid={uid} trace={trace} selected={new Set()} animateTrace={false} editMode={false} part="labels" />
    </svg>
  )
}

const Cell = ({ cap, note, children, style }: { cap: string; note?: string; children: ReactNode; style?: React.CSSProperties }) => (
  <div className="cell" style={style}>
    <div className="cap">{cap}{note && <span> · {note}</span>}</div>
    <div className="art">{children}</div>
  </div>
)

function Page({ theme, title, sub, n, children }: { theme: ThemeName; title: string; sub?: string; n: number; children: ReactNode }) {
  return (
    <section className={`page ${theme === 'dark' ? 'dark' : 'light'}`}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2>{title}</h2>
          {sub && <p className="sub">{sub}</p>}
        </div>
        <span className="theme-tag">{theme === 'dark' ? 'Modo oscuro · Grafito-Pizarra' : 'Modo claro · Swiss Daylight'}</span>
      </div>
      <div className="dt-diagram" style={{ display: 'contents' }}>{children}</div>
      <div className="foot"><span>@devtool/diagrams v1.0.1 · muestras</span><span>{n}</span></div>
    </section>
  )
}

// ── Muestras de líneas ─────────────────────────────────────────────────────
const pair = (edge: Partial<DiagramEdge>, opts: { dy?: number; type?: DiagramType; a?: string; b?: string } = {}) =>
  doc(opts.type ?? 'deps', [
    { id: 'a', label: opts.a ?? 'origen', kind: 'table', x: 0, y: 0 },
    { id: 'b', label: opts.b ?? 'destino', kind: 'view', x: 230, y: opts.dy ?? 0 },
  ], [{ id: 'e', source: 'a', target: 'b', ...edge }])

const LINE_SAMPLES: { cap: string; note: string; d: DiagramDocument }[] = [
  { cap: 'Sólida', note: 'flujo principal · FK NOT NULL', d: pair({ pattern: 'solid', geometry: 'straight' }) },
  { cap: 'Discontinua 6 4', note: 'FK opcional · retorno', d: pair({ pattern: 'dashed', geometry: 'straight' }) },
  { cap: 'Punteada 2 3', note: 'nota · referencia', d: pair({ pattern: 'dotted', geometry: 'straight' }) },
  { cap: 'Ortogonal suave r=6', note: 'er · flow · arch · class · state', d: pair({ geometry: 'orthogonal' }, { dy: 64 }) },
  { cap: 'Bézier en S', note: 'lineage · deps', d: pair({ geometry: 'bezier' }, { dy: 64 }) },
  { cap: 'Recta estricta', note: 'sequence', d: pair({ geometry: 'straight' }, { dy: 64 }) },
  { cap: 'Chevron abierto', note: 'flow · deps · arch · state', d: pair({ geometry: 'straight', arrowEnd: 'chevron' }) },
  { cap: "Crow's foot 1:N", note: 'er (muchos ⟶ uno)', d: pair({ geometry: 'straight', arrowStart: 'crowsfoot', arrowEnd: 'one' }) },
  { cap: 'Triángulo hueco', note: 'herencia', d: pair({ geometry: 'straight', arrowEnd: 'triangle-hollow' }) },
  { cap: 'Triángulo relleno 7×5', note: 'alternativa · sync', d: pair({ geometry: 'straight', arrowEnd: 'triangle-filled' }) },
  { cap: 'Implementación', note: 'discontinua + hueco', d: pair({ geometry: 'straight', kind: 'implement' }) },
  { cap: 'Sin punta', note: 'asociación', d: pair({ geometry: 'straight', arrowEnd: 'none' }) },
]

const labelTarget = doc('er', [
  { id: 'f', label: 'factura', kind: 'table', x: 0, y: 0, rows: [{ id: 'id', name: 'id', type: 'bigint', badges: ['PK'] }, { id: 'c', name: 'cliente_id', type: 'bigint', badges: ['FK', 'NN'] }] },
  { id: 'c', label: 'cliente', kind: 'table', x: 380, y: 30, rows: [{ id: 'id', name: 'id', type: 'bigint', badges: ['PK'] }] },
], [{ id: 'e', source: 'f', target: 'c', sourcePort: 'c', targetPort: 'id', label: '1:N · cliente_id' }])
const labelCenter = doc('flow', [
  { id: 'a', label: '¿Válido?', shape: 'decision', x: 0, y: 0 },
  { id: 'b', label: 'Timbrar', shape: 'process', x: 300, y: 14 },
], [{ id: 'e', source: 'a', target: 'b', label: 'Sí' }])

const crossing = doc('deps', [
  { id: 'a', label: 'a', kind: 'table', x: 0, y: 0 },
  { id: 'b', label: 'b', kind: 'table', x: 0, y: 140 },
  { id: 'c', label: 'c', kind: 'view', x: 340, y: 0 },
  { id: 'd', label: 'd', kind: 'view', x: 340, y: 140 },
], [
  { id: 'e1', source: 'a', target: 'd', geometry: 'straight' },
  { id: 'e2', source: 'b', target: 'c', geometry: 'straight' },
  { id: 'e3', source: 'a', target: 'c', geometry: 'straight', pattern: 'dashed' },
])

const traceDoc = doc('lineage', [
  { id: 's1', label: 'factura', kind: 'source', x: 0, y: 0 },
  { id: 's2', label: 'cliente', kind: 'source', x: 0, y: 90 },
  { id: 's3', label: 'catalogo', kind: 'source', x: 0, y: 180 },
  { id: 't1', label: 'fn_resumen', kind: 'transform', x: 290, y: 40 },
  { id: 't2', label: 'fn_limpia', kind: 'transform', x: 290, y: 180 },
  { id: 'd1', label: 'v_ventas_mes', kind: 'target', x: 580, y: 40 },
  { id: 'd2', label: 'v_catalogo', kind: 'target', x: 580, y: 180 },
], [
  { id: 'a', source: 's1', target: 't1' }, { id: 'b', source: 's2', target: 't1' }, { id: 'c', source: 's3', target: 't2' },
  { id: 'd', source: 't1', target: 'd1' }, { id: 'e', source: 't2', target: 'd2' }, { id: 'f', source: 's2', target: 't2', pattern: 'dashed' },
])

// ── Muestras de nodos ──────────────────────────────────────────────────────
const cols = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `columna_${i + 1}`, type: i % 2 ? 'text' : 'integer' }))
const erNodes = doc('er', [
  { id: 't', label: 'cliente', kind: 'table', x: 0, y: 0, rows: [{ id: 'id', name: 'id', type: 'bigint', badges: ['PK'] }, { id: 'r', name: 'rfc', type: 'varchar(13)', badges: ['UQ', 'NN'] }, { id: 'n', name: 'nombre', type: 'text', badges: ['NN'], note: 'COMMENT ON COLUMN' }] },
  { id: 'v', label: 'v_saldos', kind: 'view', x: 260, y: 0, rows: [{ id: 'c', name: 'cliente_id', type: 'bigint' }, { id: 's', name: 'saldo', type: 'expr' }] },
  { id: 'l', label: 'factura', kind: 'table', x: 520, y: 0, lock: { user: 'ana' }, rows: [{ id: 'id', name: 'id', type: 'bigint', badges: ['PK'] }, { id: 'c', name: 'cliente_id', type: 'bigint', badges: ['FK', 'NN'] }] },
  { id: 'p', label: 'predio', kind: 'table', x: 0, y: 170, rows: [{ id: 'id', name: 'id', type: 'bigint', badges: ['PK'] }, { id: 'g', name: 'geom', type: 'geometry', spatial: { srid: 4326, geometry: 'MultiPolygon' } }] },
  { id: 'k', label: 'bitacora', kind: 'table', x: 260, y: 170, collapsed: true, rows: [{ id: 'id', name: 'id', type: 'bigint', badges: ['PK'] }, { id: 'u', name: 'usuario_id', type: 'bigint', badges: ['FK'] }, ...cols(10)] },
  { id: 'x', label: 'tabla_borrada', kind: 'table', x: 520, y: 170, ref: { componentId: 'x', stale: true }, rows: [{ id: 'id', name: 'id', type: 'bigint', badges: ['PK'] }] },
])
const classNodes = doc('class', [
  { id: 'a', label: 'Repositorio', kind: 'interface', x: 0, y: 0, rows: [{ id: 'm', name: 'obtener(id)', type: 'T', section: 'methods', visibility: '+' }] },
  { id: 'b', label: 'Entidad', kind: 'abstract', x: 250, y: 0, rows: [{ id: 'a', name: 'id', type: 'int', section: 'attributes', visibility: '#' }, { id: 'm', name: 'validar()', type: 'bool', section: 'methods', visibility: '+' }] },
  { id: 'c', label: 'Factura', kind: 'class', x: 500, y: 0, rows: [{ id: 'a', name: 'total', type: 'float', section: 'attributes', visibility: '-' }, { id: 'm', name: 'calcular()', type: 'float', section: 'methods', visibility: '+' }] },
  { id: 'd', label: 'Estado', kind: 'enum', x: 750, y: 0, rows: [{ id: 'a', name: 'BORRADOR', section: 'attributes' }, { id: 'b', name: 'APROBADO', section: 'attributes' }] },
])
const depsNodes = doc('deps', ['table', 'view', 'trigger', 'function', 'file'].map((k, i) => ({ id: k, label: { table: 'factura', view: 'v_saldos', trigger: 'tg_audit', function: 'fn_audit()', file: 'servicio.py' }[k]!, kind: k, x: (i % 3) * 210, y: Math.floor(i / 3) * 70 })))
const lineageNodes = doc('lineage', ['source', 'transform', 'target'].map((k, i) => ({ id: k, label: ['factura', 'fn_resumen', 'v_ventas'][i], kind: k, x: i * 230, y: 0, rows: [{ id: 'r1', name: 'mes', type: 'date' }, { id: 'r2', name: 'monto', type: 'numeric' }] })))
const flowNodes = doc('flow', [
  { id: 'a', label: 'Inicio / Fin', shape: 'terminal', x: 0, y: 10 },
  { id: 'b', label: 'Proceso', shape: 'process', x: 170, y: 8 },
  { id: 'c', label: '¿Decisión?', shape: 'decision', x: 340, y: -14 },
  { id: 'd', label: 'Entrada / salida', shape: 'io', x: 530, y: 8 },
])
const stateNodes = doc('state', [
  { id: 'i', label: '', shape: 'initial', x: 0, y: 12 },
  { id: 's', label: 'Estado', shape: 'state', x: 60, y: 0 },
  { id: 'c', label: '', shape: 'choice', x: 230, y: 4 },
  { id: 'f', label: '', shape: 'final', x: 320, y: 8 },
], [{ id: 'e1', source: 'i', target: 's' }, { id: 'e2', source: 's', target: 'c', label: '[condición]' }, { id: 'e3', source: 'c', target: 'f' }])
const archNodes = doc('architecture', (['user', 'api', 'service', 'database', 'cache', 'queue', 'storage', 'external'] as const).map((ic, i) => ({ id: ic, label: { user: 'Usuario', api: 'API', service: 'Servicio', database: 'PostgreSQL', cache: 'Valkey', queue: 'Cola', storage: 'Almacenamiento', external: 'SAT (externo)' }[ic], subtitle: ic, icon: ic, x: (i % 4) * 200, y: Math.floor(i / 4) * 76 })))
const annotations = doc('architecture', [
  { id: 'api', label: 'API', icon: 'api', subtitle: 'FastAPI', groupId: 'z2', x: 40, y: 80 },
  { id: 'pg', label: 'PostgreSQL', icon: 'database', subtitle: 'PostGIS', groupId: 'z2', x: 40, y: 160 },
], [{ id: 'e', source: 'api', target: 'pg' }], {
  groups: [
    { id: 'z1', label: 'VPC / Backend', kind: 'zone', x: 0, y: 0, width: 300, height: 250 },
    { id: 'z2', label: 'Subred privada', kind: 'zone', parentId: 'z1', x: 20, y: 40, width: 260, height: 196 },
    { id: 'bx', label: 'Grupo (caja)', kind: 'box', x: 340, y: 0, width: 220, height: 110 },
  ],
  notes: [{ id: 'n', text: 'Nota técnica: conexión por pgbouncer, pool de 20.', x: 350, y: 150, width: 200, targetId: 'pg' }],
})

// ── App ────────────────────────────────────────────────────────────────────
const TOKENS: TokenKey[] = ['canvas', 'card', 'header', 'border', 'line', 'text', 'muted', 'accent', 'table', 'view', 'spatial']

function Samples() {
  const [docs, setDocs] = useState<DiagramDocument[] | null>(null)
  const [extra, setExtra] = useState<DiagramDocument | null>(null)
  useEffect(() => {
    Promise.all(DIAGRAM_TYPES.map((t) => layoutDiagram(createTemplate(t)))).then(async (ds) => {
      setDocs(ds)
      const lanes = createTemplate('flow')
      lanes.options = { direction: 'RIGHT' }
      setExtra(await layoutDiagram(lanes))
    })
  }, [])
  useEffect(() => {
    if (docs && extra) document.fonts.ready.then(() => setTimeout(() => ((window as unknown as { __ready: boolean }).__ready = true), 300))
  }, [docs, extra])
  if (!docs || !extra) return null
  let n = 0
  const both = (render: (t: ThemeName) => ReactNode) => (['dark', 'light'] as const).map((t) => <div key={t}>{render(t)}</div>)
  return (
    <>
      {/* Portada */}
      <section className="page dark" style={{ justifyContent: 'center', gap: '8mm', padding: '20mm' }}>
        <div>
          <p className="sub" style={{ fontFamily: 'JetBrains Mono', textTransform: 'uppercase', letterSpacing: '.08em' }}>DevTool · Precision Studio</p>
          <h1>@devtool/diagrams v1.0.1 · Hoja de muestras</h1>
          <p className="sub" style={{ fontSize: 13, marginTop: 6 }}>Render real de la librería (React + SVG + elkjs). Cada sección en modo oscuro y claro.</p>
        </div>
        <ol className="toc">
          <li>Paleta de tokens</li><li>Catálogo de líneas: patrones, geometrías y puntas</li><li>Etiquetas, cruces con halo y Path Tracing</li><li>Anatomía de nodos: er y class</li><li>Anatomía de nodos: lineage, deps, flow, state y architecture</li><li>Zonas, cajas y notas técnicas</li>
          {DIAGRAM_TYPES.map((t) => <li key={t}>Diagrama completo: {TEMPLATE_LABEL[t]}</li>)}
        </ol>
        <div className="dt-diagram" style={{ height: 250, display: 'flex' }}><Svg d={docs[0]} /></div>
      </section>
      {/* Paleta */}
      {both((t) => (
        <Page theme={t} n={++n} title="1 · Paleta de tokens" sub="Variables --color-* consumidas en vivo; la exportación las sustituye por estos hex.">
          <div className="sw">{TOKENS.map((k) => <div key={k}><i style={{ background: THEMES[t][k] }} />{k}<br />{THEMES[t][k]}</div>)}</div>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <Cell cap="Tipografía UI" note="Inter"><div style={{ fontSize: 22, fontWeight: 600 }}>Inter 600 · Título<br /><span style={{ fontSize: 13, fontWeight: 400, color: 'var(--color-muted)' }}>Inter 400 · etiquetas de interfaz</span></div></Cell>
            <Cell cap="Tipografía técnica" note="JetBrains Mono"><div style={{ fontFamily: 'JetBrains Mono', fontSize: 15 }}>cliente_id bigint<br /><span style={{ fontSize: 11, color: 'var(--color-muted)' }}>geometry(MultiPolygon,4326) · 1:N · SRID</span></div></Cell>
          </div>
        </Page>
      ))}
      {/* Líneas */}
      {both((t) => (
        <Page theme={t} n={++n} title="2 · Catálogo de líneas" sub="Trazo 1.5px en --color-line-strong. Puntas propias en <defs> (orient auto-start-reverse).">
          <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gridTemplateRows: 'repeat(4, 1fr)' }}>
            {LINE_SAMPLES.map((s) => <Cell key={s.cap} cap={s.cap} note={s.note}><Svg d={s.d} /></Cell>)}
          </div>
        </Page>
      ))}
      {both((t) => (
        <Page theme={t} n={++n} title="3 · Etiquetas, cruces y Path Tracing" sub="Píldora JetBrains Mono 10.5px. Halo de 5px color canvas bajo cada trazo. Tracing: cadena a 2px acento, resto al 22%.">
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1.3fr' }}>
            <Cell cap="Etiqueta anclada al destino" note="er · deps"><Svg d={labelTarget} /></Cell>
            <Cell cap="Etiqueta centrada" note="flow · state · sequence"><Svg d={labelCenter} /></Cell>
            <Cell cap="Cruces con halo (gap estilo Figma)"><Svg d={crossing} /></Cell>
            <Cell cap="Path Tracing" note="hover/selección en fn_resumen"><TracedSvg d={traceDoc} from="t1" /></Cell>
          </div>
        </Page>
      ))}
      {/* Nodos */}
      {both((t) => (
        <Page theme={t} n={++n} title="4 · Anatomía de nodos: er y class" sub="Franja 2px: azul tabla, cian vista, ámbar bloqueada. Badges PK/FK, pin PostGIS + SRID, colapso PK/FK, referencia eliminada.">
          <div className="grid" style={{ gridTemplateRows: '1.6fr 1fr' }}>
            <Cell cap="er" note="tabla · vista · bloqueada @ana · PostGIS · colapsada (+N columnas) · stale"><Svg d={erNodes} /></Cell>
            <Cell cap="class" note="interface · abstract · class · enum"><Svg d={classNodes} /></Cell>
          </div>
        </Page>
      ))}
      {both((t) => (
        <Page theme={t} n={++n} title="5 · Anatomía de nodos: lineage, deps, flow, state, architecture">
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr 1fr' }}>
            <Cell cap="lineage" note="origen · transformación · destino"><Svg d={lineageNodes} /></Cell>
            <Cell cap="deps" note="tabla · vista · trigger · función · archivo"><Svg d={depsNodes} /></Cell>
            <Cell cap="flow" note="cápsula · proceso r=8 · rombo · E/S"><Svg d={flowNodes} /></Cell>
            <Cell cap="state" note="inicial · estado · elección · final"><Svg d={stateNodes} /></Cell>
            <Cell cap="architecture" note="íconos lucide" style={{ gridColumn: 'span 2' }}><Svg d={archNodes} /></Cell>
          </div>
        </Page>
      ))}
      {both((t) => (
        <Page theme={t} n={++n} title="6 · Zonas, cajas, carriles y notas" sub="Zona: fondo subtle, borde discontinuo, pestaña. Nota técnica conectada con punteada 2 3.">
          <div className="grid" style={{ gridTemplateColumns: '1fr 1.6fr' }}>
            <Cell cap="Zonas anidadas · caja · nota"><Svg d={annotations} /></Cell>
            <Cell cap="Carriles (swimlane)"><Svg d={extra} pad={8} /></Cell>
          </div>
        </Page>
      ))}
      {/* Diagramas completos */}
      {DIAGRAM_TYPES.map((ty, i) => both((t) => (
        <Page theme={t} n={++n} title={`${7 + i} · ${TEMPLATE_LABEL[ty]}`} sub={TEMPLATE_DESCRIPTION[ty]}>
          <div className="grid"><Cell cap={ty}><Svg d={docs[i]} pad={20} /></Cell></div>
        </Page>
      )))}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Samples /></StrictMode>)

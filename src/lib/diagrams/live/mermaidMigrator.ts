/**
 * Conversor de bloques Mermaid legacy a DiagramDocument.
 * Soporta flowchart/graph, erDiagram, sequenceDiagram, stateDiagram(-v2) y classDiagram.
 * Lo que no tiene equivalente (estilos, clics, classDef…) se descarta y se informa en `warnings`.
 */
import { DIAGRAM_SCHEMA_VERSION, type DiagramDocument, type DiagramEdge, type DiagramGroup, type DiagramNode, type DiagramRow, type NodeShape, type SeqFragment, type SeqMessage, type SeqMessageKind } from '../types'
import { layoutSequence } from '../layout/sequenceLayout'

export interface MigrationResult {
  doc: DiagramDocument
  warnings: string[]
}

const unquote = (s: string) => s.trim().replace(/^"(.*)"$/s, '$1').replace(/^'(.*)'$/s, '$1').replace(/<br\s*\/?>/gi, ' ').trim()

function cleanLines(src: string): string[] {
  return src
    .replace(/%%\{[\s\S]*?\}%%/g, '')
    .split(/\r?\n/)
    .map((l) => l.replace(/%%.*$/, '').trim())
    .filter(Boolean)
}

function base(type: DiagramDocument['type'], title: string): DiagramDocument {
  return { version: DIAGRAM_SCHEMA_VERSION, type, title, nodes: [], edges: [], groups: [], notes: [], meta: { migratedFrom: 'mermaid' } }
}

export function detectMermaidKind(src: string): 'flow' | 'er' | 'sequence' | 'state' | 'class' | null {
  const first = cleanLines(src).find((l) => !/^(title|accTitle|accDescr)\b/.test(l) && l !== '---' && !/^\w+:/.test(l)) ?? ''
  if (/^(flowchart|graph)\b/i.test(first)) return 'flow'
  if (/^erDiagram\b/.test(first)) return 'er'
  if (/^sequenceDiagram\b/.test(first)) return 'sequence'
  if (/^stateDiagram(-v2)?\b/.test(first)) return 'state'
  if (/^classDiagram\b/.test(first)) return 'class'
  return null
}

export function migrateMermaid(src: string, title = 'Diagrama migrado'): MigrationResult {
  // Front-matter --- title: X ---
  const fm = src.match(/^\s*---\s*\n([\s\S]*?)\n---\s*\n/)
  let body = src
  if (fm) {
    const t = fm[1].match(/title:\s*(.+)/)
    if (t) title = unquote(t[1])
    body = src.slice(fm[0].length)
  }
  const kind = detectMermaidKind(body)
  switch (kind) {
    case 'flow':
      return migrateFlow(body, title)
    case 'er':
      return migrateEr(body, title)
    case 'sequence':
      return migrateSequence(body, title)
    case 'state':
      return migrateState(body, title)
    case 'class':
      return migrateClass(body, title)
    default:
      throw new Error('Tipo de diagrama Mermaid no soportado (se admiten flowchart, erDiagram, sequenceDiagram, stateDiagram y classDiagram)')
  }
}

// ── Flowchart ──────────────────────────────────────────────────────────────
const SHAPES: { re: RegExp; shape: NodeShape }[] = [
  { re: /^\(\[([\s\S]*?)\]\)/, shape: 'terminal' },
  { re: /^\[\(([\s\S]*?)\)\]/, shape: 'process' },
  { re: /^\(\(\(([\s\S]*?)\)\)\)/, shape: 'terminal' },
  { re: /^\(\(([\s\S]*?)\)\)/, shape: 'terminal' },
  { re: /^\{\{([\s\S]*?)\}\}/, shape: 'process' },
  { re: /^\[\/([\s\S]*?)[/\\]\]/, shape: 'io' },
  { re: /^\[\\([\s\S]*?)[/\\]\]/, shape: 'io' },
  { re: /^\[\[([\s\S]*?)\]\]/, shape: 'process' },
  { re: /^\[([\s\S]*?)\]/, shape: 'process' },
  { re: /^\(([\s\S]*?)\)/, shape: 'process' },
  { re: /^\{([\s\S]*?)\}/, shape: 'decision' },
  { re: /^>([\s\S]*?)\]/, shape: 'process' },
]

const ID_RE = /^([\p{L}\p{N}_][\p{L}\p{N}_.\-:]*)/u
const LINK_TEXT_RE = /^(<)?(--|==|-\.)(?!-|>|=|\.)\s*(.+?)\s*(-->|---|==>|===|\.->|\.-|--o|--x)/
const LINK_RE = /^(<)?(-{2,}>|-{3,}|={2,}>|={3,}|-\.+->|-\.+-|--o|--x|~~~)(?:\s*\|([^|]*)\|)?/

interface FlowLink {
  dashed: boolean
  arrow: boolean
  label?: string
}

function parseNodeToken(s: string): { id: string; label?: string; shape?: NodeShape; rest: string } | null {
  const m = s.match(ID_RE)
  if (!m) return null
  let rest = s.slice(m[0].length)
  // ':::clase' se descarta
  rest = rest.replace(/^:::[\w-]+/, '')
  for (const sh of SHAPES) {
    const mm = rest.match(sh.re)
    if (mm) return { id: m[1], label: unquote(mm[1]), shape: sh.shape, rest: rest.slice(mm[0].length).replace(/^:::[\w-]+/, '') }
  }
  return { id: m[1], rest }
}

function parseLink(s: string): { link: FlowLink; rest: string } | null {
  const t = s.match(LINK_TEXT_RE)
  if (t) {
    const end = t[4]
    return { link: { dashed: t[2] === '-.' || end.startsWith('.'), arrow: /[>ox]$/.test(end), label: unquote(t[3]) }, rest: s.slice(t[0].length) }
  }
  const m = s.match(LINK_RE)
  if (m) {
    const tok = m[2]
    if (tok === '~~~') return { link: { dashed: true, arrow: false, label: undefined }, rest: s.slice(m[0].length) }
    return { link: { dashed: tok.includes('.'), arrow: /[>ox]$/.test(tok), label: m[3] ? unquote(m[3]) : undefined }, rest: s.slice(m[0].length) }
  }
  return null
}

function migrateFlow(src: string, title: string): MigrationResult {
  const lines = cleanLines(src)
  const warnings: string[] = []
  const doc = base('flow', title)
  const head = lines.shift() ?? ''
  const dir = head.match(/\b(TD|TB|BT|LR|RL)\b/i)?.[1]?.toUpperCase()
  doc.options = { direction: dir === 'LR' || dir === 'RL' ? 'RIGHT' : 'DOWN' }
  const nodes = new Map<string, DiagramNode>()
  const groupStack: DiagramGroup[] = []
  let ignored = 0
  let eid = 0
  const ensure = (id: string, label?: string, shape?: NodeShape) => {
    let n = nodes.get(id)
    if (!n) {
      n = { id, label: label ?? id, shape: shape ?? 'process' }
      const g = groupStack[groupStack.length - 1]
      if (g) n.groupId = g.id
      nodes.set(id, n)
      doc.nodes.push(n)
    } else if (label != null) {
      n.label = label
      if (shape) n.shape = shape
    }
    return n
  }
  for (const raw of lines) {
    const line = raw.replace(/;\s*$/, '')
    if (/^(classDef|class|style|linkStyle|click|direction)\b/.test(line)) {
      ignored++
      continue
    }
    const sg = line.match(/^subgraph\s+(.+)$/)
    if (sg) {
      const spec = sg[1].trim()
      const m = spec.match(/^([\w-]+)\s*\[(.*)\]$/)
      const g: DiagramGroup = { id: `sg_${m ? m[1] : spec.replace(/\W+/g, '_')}`, label: unquote(m ? m[2] : spec), kind: 'box', parentId: groupStack[groupStack.length - 1]?.id }
      doc.groups.push(g)
      groupStack.push(g)
      continue
    }
    if (line === 'end') {
      groupStack.pop()
      continue
    }
    // Secuencia: grupo-de-nodos (link grupo-de-nodos)*
    let rest = line
    let prev: DiagramNode[] = []
    let pending: FlowLink | null = null
    let ok = true
    while (rest.length) {
      const group: DiagramNode[] = []
      for (;;) {
        const tok = parseNodeToken(rest)
        if (!tok) {
          ok = false
          break
        }
        group.push(ensure(tok.id, tok.label, tok.shape))
        rest = tok.rest.trimStart()
        if (rest.startsWith('&')) {
          rest = rest.slice(1).trimStart()
          continue
        }
        break
      }
      if (!ok) break
      if (pending) {
        for (const a of prev)
          for (const b of group)
            doc.edges.push({
              id: `e${++eid}`,
              source: a.id,
              target: b.id,
              ...(pending.label ? { label: pending.label } : {}),
              ...(pending.dashed ? { pattern: 'dashed' as const } : {}),
              ...(pending.arrow ? {} : { arrowEnd: 'none' as const }),
            })
      }
      prev = group
      pending = null
      if (!rest) break
      const l = parseLink(rest)
      if (!l) {
        ok = false
        break
      }
      pending = l.link
      rest = l.rest.trimStart()
    }
    if (!ok) warnings.push(`Línea no reconocida: ${raw}`)
  }
  // Inicio/fin: cápsulas en nodos fuente/sumidero con forma terminal ya detectada
  if (ignored) warnings.push(`${ignored} instrucciones de estilo/interacción descartadas (classDef, style, click…)`)
  return { doc, warnings }
}

// ── ER ─────────────────────────────────────────────────────────────────────
function migrateEr(src: string, title: string): MigrationResult {
  const lines = cleanLines(src).slice(1)
  const warnings: string[] = []
  const doc = base('er', title)
  const nodes = new Map<string, DiagramNode>()
  const ensure = (id: string) => {
    const key = unquote(id)
    let n = nodes.get(key)
    if (!n) {
      n = { id: key, label: key, kind: 'table', rows: [] }
      nodes.set(key, n)
      doc.nodes.push(n)
    }
    return n
  }
  let current: DiagramNode | null = null
  let eid = 0
  for (const line of lines) {
    if (current) {
      if (line === '}') {
        current = null
        continue
      }
      const m = line.match(/^([\w().,\[\]-]+)\s+([\w-]+)(?:\s+((?:PK|FK|UK)(?:\s*,\s*(?:PK|FK|UK))*))?(?:\s+"([^"]*)")?$/)
      if (!m) {
        warnings.push(`Atributo no reconocido en ${current.label}: ${line}`)
        continue
      }
      const keys = (m[3] ?? '').split(/\s*,\s*/).filter(Boolean)
      const badges: DiagramRow['badges'] = []
      if (keys.includes('PK')) badges.push('PK')
      if (keys.includes('FK')) badges.push('FK')
      if (keys.includes('UK')) badges.push('UQ')
      const sp = m[1].match(/^(geometry|geography)(?:\((\w+)(?:,(\d+))?\))?/i)
      current.rows!.push({ id: m[2], name: m[2], type: m[1], badges, ...(m[4] ? { note: m[4] } : {}), ...(sp ? { spatial: { geometry: sp[2], srid: sp[3] ? Number(sp[3]) : undefined } } : {}) })
      continue
    }
    const block = line.match(/^("?[\w-]+"?)\s*(?:\[[^\]]*\])?\s*\{\s*$/)
    if (block) {
      current = ensure(block[1])
      continue
    }
    const rel = line.match(/^("?[\w-]+"?)\s+([|}o][|o]|[|}][o|]|\}\||\}o|\|\||\|o|o\|)(--|\.\.)([|o][|{]|\|\||o\{|\|\{|o\||\|o)\s+("?[\w-]+"?)\s*:\s*(.+)$/)
    if (rel) {
      const a = ensure(rel[1])
      const b = ensure(rel[5])
      const manyA = rel[2].includes('}')
      const manyB = rel[4].includes('{')
      const card = manyA && manyB ? 'N:M' : manyA || manyB ? '1:N' : '1:1'
      const label = unquote(rel[6])
      // source = lado "muchos" (hija), target = lado "uno"
      const [child, parent] = manyA && !manyB ? [a, b] : [b, a]
      const optional = rel[2].includes('o') || rel[4].includes('o')
      const e: DiagramEdge = { id: `e${++eid}`, source: child.id, target: parent.id, label: `${card} · ${label}`, kind: 'fk', ...(rel[3] === '..' || optional ? { pattern: 'dashed' as const } : {}) }
      if (card === '1:1') e.arrowStart = 'one'
      if (card === 'N:M') e.arrowEnd = 'crowsfoot'
      doc.edges.push(e)
      continue
    }
    const lone = line.match(/^("?[\w-]+"?)$/)
    if (lone) {
      ensure(lone[1])
      continue
    }
    warnings.push(`Línea no reconocida: ${line}`)
  }
  return { doc, warnings }
}

// ── Secuencia ──────────────────────────────────────────────────────────────
const ARROWS: [string, SeqMessageKind][] = [
  ['-->>', 'return'],
  ['->>', 'sync'],
  ['--x', 'async'],
  ['-x', 'async'],
  ['--)', 'async'],
  ['-)', 'async'],
  ['-->', 'return'],
  ['->', 'sync'],
]

function migrateSequence(src: string, title: string): MigrationResult {
  const lines = cleanLines(src).slice(1)
  const warnings: string[] = []
  const doc = base('sequence', title)
  const parts: { id: string; label: string; kind?: 'actor' | 'database' | 'queue' }[] = []
  const messages: SeqMessage[] = []
  const fragments: SeqFragment[] = []
  const stack: { kind: SeqFragment['kind']; label?: string; start: number; branches: { label?: string; start: number }[] }[] = []
  const pendingNotes: { text: string; over: string; at: number }[] = []
  const ensure = (id: string, label?: string, kind?: 'actor' | 'database' | 'queue') => {
    let p = parts.find((x) => x.id === id)
    if (!p) {
      p = { id, label: label ?? id, ...(kind ? { kind } : {}) }
      parts.push(p)
    } else if (label) p.label = label
    return p
  }
  let mid = 0
  for (const line of lines) {
    let m: RegExpMatchArray | null
    if ((m = line.match(/^(participant|actor|database|queue|boundary|control|entity|collections)\s+(.+?)(?:\s+as\s+(.+))?$/))) {
      const kind = m[1] === 'actor' ? 'actor' : m[1] === 'database' ? 'database' : m[1] === 'queue' ? 'queue' : undefined
      ensure(unquote(m[2]), m[3] ? unquote(m[3]) : undefined, kind)
      continue
    }
    if ((m = line.match(/^title:?\s+(.+)$/))) {
      doc.title = unquote(m[1])
      continue
    }
    if (/^(autonumber|box\b|end box|links?\b|properties\b|details\b)/.test(line)) continue
    if ((m = line.match(/^(activate|deactivate)\s+(.+)$/))) {
      const who = unquote(m[2])
      for (let i = messages.length - 1; i >= 0; i--) {
        const msg = messages[i]
        if (m[1] === 'activate' && msg.to === who) {
          msg.activate = true
          break
        }
        if (m[1] === 'deactivate' && msg.from === who) {
          msg.deactivate = true
          break
        }
      }
      continue
    }
    if ((m = line.match(/^(alt|opt|loop|par|critical|break|rect)\b\s*(.*)$/))) {
      const k = m[1] === 'alt' || m[1] === 'opt' || m[1] === 'loop' || m[1] === 'par' ? m[1] : 'opt'
      if (k !== m[1] && m[1] !== 'rect') warnings.push(`Fragmento "${m[1]}" convertido a opt`)
      stack.push({ kind: k, label: m[1] === 'rect' ? undefined : m[2] || undefined, start: messages.length, branches: [] })
      if (m[1] === 'rect') stack[stack.length - 1].label = '__rect__'
      continue
    }
    if ((m = line.match(/^(else|and|option)\b\s*(.*)$/))) {
      stack[stack.length - 1]?.branches.push({ label: m[2] || undefined, start: messages.length })
      continue
    }
    if (line === 'end') {
      const f = stack.pop()
      if (!f || f.label === '__rect__') continue
      if (f.start >= messages.length) {
        warnings.push(`Fragmento ${f.kind} vacío descartado`)
        continue
      }
      fragments.push({
        id: `f${fragments.length + 1}`,
        kind: f.kind,
        ...(f.label ? { label: f.label } : {}),
        startId: messages[f.start].id,
        endId: messages[messages.length - 1].id,
        ...(f.branches.length ? { branches: f.branches.filter((b) => b.start < messages.length).map((b) => ({ label: b.label, startId: messages[b.start].id })) } : {}),
      })
      continue
    }
    if ((m = line.match(/^note\s+(?:over|left of|right of)\s+([^:]+):\s*(.*)$/i))) {
      pendingNotes.push({ text: unquote(m[2]), over: unquote(m[1].split(',')[0]), at: messages.length })
      continue
    }
    let parsed = false
    for (const [tok, kind] of ARROWS) {
      const i = line.indexOf(tok)
      if (i <= 0) continue
      const from = unquote(line.slice(0, i))
      let rest = line.slice(i + tok.length).trim()
      let act: '+' | '-' | null = null
      if (rest[0] === '+' || rest[0] === '-') {
        act = rest[0] as '+' | '-'
        rest = rest.slice(1).trim()
      }
      const ci = rest.indexOf(':')
      const to = unquote(ci >= 0 ? rest.slice(0, ci) : rest)
      const label = ci >= 0 ? rest.slice(ci + 1).trim() : ''
      if (!from || !to) break
      ensure(from)
      ensure(to)
      const msg: SeqMessage = { id: `m${++mid}`, from, to, label: unquote(label), kind: from === to ? 'self' : kind }
      if (act === '+') msg.activate = true
      if (act === '-') msg.deactivate = true
      // Mermaid "-" desactiva al emisor; activaciones explícitas mandan
      if (kind === 'sync' && act !== '+') msg.activate = false
      if (kind === 'return' && act !== '-') msg.deactivate = false
      messages.push(msg)
      parsed = true
      break
    }
    if (!parsed) warnings.push(`Línea no reconocida: ${line}`)
  }
  doc.sequence = { participants: parts, messages, fragments }
  if (pendingNotes.length) {
    const l = layoutSequence(doc.sequence)
    for (const [i, n] of pendingNotes.entries()) {
      const p = l.participants.find((x) => x.id === n.over)
      const msg = l.messages[Math.min(n.at, l.messages.length - 1)]
      doc.notes.push({ id: `note${i + 1}`, text: n.text, x: (p?.cx ?? 0) + 16, y: (msg?.y ?? l.height) - 40, width: 180 })
    }
    warnings.push(`${pendingNotes.length} notas convertidas a notas técnicas (posición aproximada)`)
  }
  return { doc, warnings }
}

// ── Estados ────────────────────────────────────────────────────────────────
function migrateState(src: string, title: string): MigrationResult {
  const lines = cleanLines(src).slice(1)
  const warnings: string[] = []
  const doc = base('state', title)
  doc.options = { direction: 'DOWN' }
  const nodes = new Map<string, DiagramNode>()
  const scope: DiagramGroup[] = []
  let eid = 0
  const scopeId = () => scope[scope.length - 1]?.id ?? 'root'
  const ensure = (raw: string, role: 'source' | 'target') => {
    let id = raw.trim()
    let shape: NodeShape = 'state'
    if (id === '[*]') {
      id = role === 'source' ? `__start_${scopeId()}` : `__end_${scopeId()}`
      shape = role === 'source' ? 'initial' : 'final'
    }
    let n = nodes.get(id)
    if (!n) {
      n = { id, label: shape === 'state' ? id : '', shape }
      if (scope.length) n.groupId = scopeId()
      nodes.set(id, n)
      doc.nodes.push(n)
    }
    return n
  }
  for (const line of lines) {
    let m: RegExpMatchArray | null
    if (/^(direction|classDef|class|note|end note)\b/.test(line) || line.startsWith('%%')) continue
    if ((m = line.match(/^state\s+"([^"]+)"\s+as\s+([\w-]+)\s*(\{)?$/))) {
      const n = ensure(m[2], 'source')
      n.label = m[1]
      if (m[3]) {
        const g: DiagramGroup = { id: `grp_${m[2]}`, label: m[1], kind: 'box', parentId: scope[scope.length - 1]?.id }
        doc.groups.push(g)
        scope.push(g)
        doc.nodes = doc.nodes.filter((x) => x.id !== m![2])
        nodes.delete(m[2])
      }
      continue
    }
    if ((m = line.match(/^state\s+([\w-]+)\s*<<(choice|fork|join)>>$/))) {
      const n = ensure(m[1], 'source')
      n.shape = 'choice'
      n.label = ''
      continue
    }
    if ((m = line.match(/^state\s+([\w-]+)\s*\{$/))) {
      const g: DiagramGroup = { id: `grp_${m[1]}`, label: m[1], kind: 'box', parentId: scope[scope.length - 1]?.id }
      doc.groups.push(g)
      scope.push(g)
      continue
    }
    if (line === '}') {
      scope.pop()
      continue
    }
    if ((m = line.match(/^(\[\*\]|[\w-]+)\s*-->\s*(\[\*\]|[\w-]+)\s*(?::\s*(.*))?$/))) {
      const resolve = (x: string, role: 'source' | 'target') => {
        if (x !== '[*]' && doc.groups.some((g) => g.id === `grp_${x}`)) {
          // Transición hacia/desde un estado compuesto: se conecta con su inicio/fin interno
          return ensure(role === 'target' ? `__start_grp_${x}` : `__end_grp_${x}`, role)
        }
        return ensure(x, role)
      }
      const a = resolve(m[1], 'source')
      const b = resolve(m[2], 'target')
      doc.edges.push({ id: `e${++eid}`, source: a.id, target: b.id, ...(m[3] ? { label: m[3].trim() } : {}) })
      continue
    }
    if ((m = line.match(/^([\w-]+)\s*:\s*(.+)$/))) {
      ensure(m[1], 'source').label = m[2].trim()
      continue
    }
    if ((m = line.match(/^([\w-]+)$/))) {
      ensure(m[1], 'source')
      continue
    }
    warnings.push(`Línea no reconocida: ${line}`)
  }
  // Estados compuestos referenciados antes de declararse: las transiciones van a su inicio/fin interno
  for (const g of doc.groups) {
    const plain = g.id.replace(/^grp_/, '')
    if (!nodes.has(plain)) continue
    doc.nodes = doc.nodes.filter((n) => n.id !== plain)
    for (const e of doc.edges) {
      if (e.target === plain) e.target = `__start_${g.id}`
      if (e.source === plain) e.source = `__end_${g.id}`
    }
    for (const id of [`__start_${g.id}`, `__end_${g.id}`])
      if (!doc.nodes.some((n) => n.id === id) && doc.edges.some((e) => e.source === id || e.target === id)) doc.nodes.push({ id, label: '', groupId: g.id })
  }
  // Inicios/fines internos de compuestos creados por referencia
  for (const n of doc.nodes) {
    const sm = n.id.match(/^__(start|end)_(grp_.+)$/)
    if (sm) {
      n.shape = sm[1] === 'start' ? 'initial' : 'final'
      n.label = ''
      n.groupId = sm[2]
    }
  }
  return { doc, warnings }
}

// ── Clases ─────────────────────────────────────────────────────────────────
function parseMember(raw: string): DiagramRow {
  let s = raw.trim().replace(/[$*]$/, '')
  let visibility: DiagramRow['visibility']
  if ('+-#~'.includes(s[0])) {
    visibility = s[0] as DiagramRow['visibility']
    s = s.slice(1).trim()
  }
  const id = `${visibility ?? ''}${s}`.replace(/\s+/g, '_')
  if (s.includes('(')) {
    const close = s.lastIndexOf(')')
    const name = s.slice(0, close + 1).trim()
    const type = s.slice(close + 1).replace(/^[\s:]+/, '').replace(/[$*]$/, '').trim()
    return { id, name, ...(type ? { type } : {}), visibility, section: 'methods' }
  }
  const colon = s.match(/^([\w~<>[\],]+)\s*:\s*(.+)$/)
  if (colon) return { id, name: colon[1], type: colon[2].trim(), visibility, section: 'attributes' }
  const parts = s.split(/\s+/)
  if (parts.length >= 2) return { id, name: parts[parts.length - 1], type: parts.slice(0, -1).join(' ').replace(/~/g, '<').replace(/<([^<]*)$/, '<$1>'), visibility, section: 'attributes' }
  return { id, name: s, visibility, section: 'attributes' }
}

const CLASS_REL = /^([\w~]+)\s*(?:"[^"]*"\s*)?(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|<\.\.|--|\.\.)\s*(?:"[^"]*"\s*)?([\w~]+)\s*(?::\s*(.*))?$/

function migrateClass(src: string, title: string): MigrationResult {
  const lines = cleanLines(src).slice(1)
  const warnings: string[] = []
  const doc = base('class', title)
  const nodes = new Map<string, DiagramNode>()
  const ensure = (raw: string) => {
    const id = raw.replace(/~.*~$/, '')
    let n = nodes.get(id)
    if (!n) {
      n = { id, label: raw.replace(/~(.*)~$/, '<$1>'), kind: 'class', rows: [] }
      nodes.set(id, n)
      doc.nodes.push(n)
    }
    return n
  }
  let current: DiagramNode | null = null
  let eid = 0
  for (const line of lines) {
    let m: RegExpMatchArray | null
    if (current) {
      if (line === '}') {
        current = null
        continue
      }
      if ((m = line.match(/^<<\s*(\w+)\s*>>$/))) {
        current.kind = m[1].toLowerCase()
        continue
      }
      current.rows!.push(parseMember(line))
      continue
    }
    if ((m = line.match(/^class\s+([\w~]+)\s*(?:\[[^\]]*\])?\s*(\{)?\s*$/))) {
      const n = ensure(m[1])
      if (m[2]) current = n
      continue
    }
    if ((m = line.match(/^<<\s*(\w+)\s*>>\s*([\w~]+)$/))) {
      ensure(m[2]).kind = m[1].toLowerCase()
      continue
    }
    if ((m = line.match(CLASS_REL))) {
      const a = ensure(m[1])
      const b = ensure(m[3])
      const op = m[2]
      const label = m[4]?.trim()
      const e = (source: string, target: string, extra: Partial<DiagramEdge>): DiagramEdge => ({ id: `e${++eid}`, source, target, ...(label ? { label } : {}), ...extra })
      switch (op) {
        case '<|--':
          doc.edges.push(e(b.id, a.id, { kind: 'inherit' }))
          break
        case '--|>':
          doc.edges.push(e(a.id, b.id, { kind: 'inherit' }))
          break
        case '<|..':
          doc.edges.push(e(b.id, a.id, { kind: 'implement' }))
          break
        case '..|>':
          doc.edges.push(e(a.id, b.id, { kind: 'implement' }))
          break
        case '-->':
          doc.edges.push(e(a.id, b.id, { kind: 'association' }))
          break
        case '<--':
          doc.edges.push(e(b.id, a.id, { kind: 'association' }))
          break
        case '..>':
          doc.edges.push(e(a.id, b.id, { kind: 'dependency', pattern: 'dashed' }))
          break
        case '<..':
          doc.edges.push(e(b.id, a.id, { kind: 'dependency', pattern: 'dashed' }))
          break
        case '*--':
        case '--*':
        case 'o--':
        case '--o':
          doc.edges.push(e(a.id, b.id, { kind: 'association', arrowEnd: 'none', ...(label ? {} : { label: op.includes('*') ? 'compone' : 'agrega' }) }))
          break
        case '..':
          doc.edges.push(e(a.id, b.id, { kind: 'dependency', pattern: 'dashed', arrowEnd: 'none' }))
          break
        default:
          doc.edges.push(e(a.id, b.id, { kind: 'association', arrowEnd: 'none' }))
      }
      continue
    }
    if ((m = line.match(/^([\w~]+)\s*:\s*(.+)$/))) {
      ensure(m[1]).rows!.push(parseMember(m[2]))
      continue
    }
    if (/^(note|classDef|cssClass|style|click|link|callback|direction)\b/.test(line)) continue
    warnings.push(`Línea no reconocida: ${line}`)
  }
  // Ids de fila únicos por clase
  for (const n of doc.nodes) {
    const seen = new Map<string, number>()
    for (const r of n.rows ?? []) {
      const k = seen.get(r.id) ?? 0
      seen.set(r.id, k + 1)
      if (k) r.id = `${r.id}_${k}`
    }
  }
  return { doc, warnings }
}

// ── Markdown y DiagramOut ──────────────────────────────────────────────────
const FENCE_RE = /(^|\n)(`{3,}|~{3,})[ \t]*mermaid[ \t]*\n([\s\S]*?)\n\2[ \t]*(?=\n|$)/g

/** Convierte todos los bloques ```mermaid de un Markdown a ```dt-diagram (los que fallen se quedan igual). */
export function convertMermaidBlocks(markdown: string): { markdown: string; converted: number; failed: { index: number; error: string }[] } {
  let converted = 0
  const failed: { index: number; error: string }[] = []
  let i = 0
  const out = markdown.replace(FENCE_RE, (whole, lead: string, fence: string, body: string) => {
    const index = i++
    try {
      const { doc } = migrateMermaid(body)
      converted++
      return `${lead}${fence}dt-diagram\n${JSON.stringify(doc, null, 2)}\n${fence}`
    } catch (e) {
      failed.push({ index, error: (e as Error).message })
      return whole
    }
  })
  return { markdown: out, converted, failed }
}

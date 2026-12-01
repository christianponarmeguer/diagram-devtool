/**
 * Motor de layout de secuencia (TypeScript puro, sin DOM).
 * Actores en X, lifelines punteadas, activaciones apiladas, mensajes sync/async/return/self
 * y fragmentos alt/opt/loop/par.
 */
import type { SeqMessage, SeqMessageKind, SequenceSection } from '../types'
import { textWidth } from './geometry'

export const SEQ = {
  headerH: 40,
  topPad: 8,
  firstGap: 32,
  rowH: 40,
  selfRowH: 56,
  selfLoopW: 36,
  selfLoopH: 22,
  minGap: 72,
  labelPad: 40,
  actW: 10,
  fragHeader: 26,
  fragBranch: 22,
  fragEndPad: 14,
  fragPadX: 18,
  bottomPad: 28,
} as const

export interface SeqParticipantBox {
  id: string
  label: string
  kind?: string
  x: number
  cx: number
  y: number
  width: number
  height: number
}

export interface SeqMessageLayout {
  id: string
  kind: SeqMessageKind
  label: string
  from: string
  to: string
  y: number
  x1: number
  x2: number
  /** Solo self: rectángulo del bucle */
  self?: { x: number; y1: number; y2: number; width: number }
  labelX: number
  labelY: number
}

export interface SeqActivationLayout {
  participantId: string
  x: number
  y1: number
  y2: number
  depth: number
}

export interface SeqFragmentLayout {
  id: string
  kind: 'alt' | 'opt' | 'loop' | 'par'
  label?: string
  x: number
  y: number
  width: number
  height: number
  depth: number
  branches: { label?: string; y: number }[]
}

export interface SequenceLayout {
  participants: SeqParticipantBox[]
  lifelines: { id: string; x: number; y1: number; y2: number }[]
  messages: SeqMessageLayout[]
  activations: SeqActivationLayout[]
  fragments: SeqFragmentLayout[]
  width: number
  height: number
}

const labelW = (s: string | undefined) => (s ? textWidth(s, 11.5) : 0)

/** Normaliza: mensaje con from === to se trata como self. */
function kindOf(m: SeqMessage): SeqMessageKind {
  return m.from === m.to ? 'self' : m.kind === 'self' ? 'sync' : m.kind
}

export function layoutSequence(seq: SequenceSection): SequenceLayout {
  const parts = seq.participants
  const index = new Map(parts.map((p, i) => [p.id, i]))
  const msgs = seq.messages.filter((m) => index.has(m.from) && index.has(m.to))

  // ── X: anchos de tarjeta y separación mínima entre centros ────────────────
  const widths = parts.map((p) => Math.max(112, textWidth(p.label, 13) + 40))
  const cx: number[] = []
  let cursor = 0
  parts.forEach((_, i) => {
    if (i === 0) cx.push(widths[0] / 2)
    else cx.push(cx[i - 1] + Math.max(SEQ.minGap + (widths[i - 1] + widths[i]) / 2 - 40, widths[i - 1] / 2 + widths[i] / 2 + 32))
    cursor = cx[i]
  })
  // Relajación: cada mensaje exige espacio para su etiqueta
  for (let iter = 0; iter < 8; iter++) {
    let changed = false
    for (const m of msgs) {
      const a = index.get(m.from)!
      const b = index.get(m.to)!
      if (kindOf(m) === 'self') {
        if (a + 1 < parts.length) {
          const need = SEQ.selfLoopW + labelW(m.label) + 24
          if (cx[a + 1] - cx[a] < need) {
            const d = need - (cx[a + 1] - cx[a])
            for (let k = a + 1; k < parts.length; k++) cx[k] += d
            changed = true
          }
        }
        continue
      }
      const lo = Math.min(a, b)
      const hi = Math.max(a, b)
      const need = labelW(m.label) + SEQ.labelPad
      const have = cx[hi] - cx[lo]
      if (have < need) {
        const d = need - have
        for (let k = hi; k < parts.length; k++) cx[k] += d
        changed = true
      }
    }
    if (!changed) break
  }
  void cursor

  // Profundidad de anidación de fragmentos (para márgenes X)
  const msgIdx = new Map(msgs.map((m, i) => [m.id, i]))
  const frags = seq.fragments
    .filter((f) => msgIdx.has(f.startId) && msgIdx.has(f.endId))
    .map((f) => ({ f, s: msgIdx.get(f.startId)!, e: msgIdx.get(f.endId)! }))
    .map((x) => (x.s <= x.e ? x : { ...x, s: x.e, e: x.s }))
  const fragDepth = (i: number) => {
    const me = frags[i]
    return frags.filter((o, j) => j !== i && o.s <= me.s && o.e >= me.e && (o.s < me.s || o.e > me.e || j < i)).length
  }
  const maxDepth = frags.reduce((d, _, i) => Math.max(d, fragDepth(i) + 1), 0)
  const offsetX = maxDepth * SEQ.fragPadX + 8
  for (let i = 0; i < cx.length; i++) cx[i] += offsetX

  // ── Y: filas de mensajes, con espacio para cabeceras/ramas/cierres ────────
  const startsAt = new Map<number, number>()
  const branchAt = new Map<number, number>()
  const endsAt = new Map<number, number>()
  for (const { f, s, e } of frags) {
    startsAt.set(s, (startsAt.get(s) ?? 0) + 1)
    endsAt.set(e, (endsAt.get(e) ?? 0) + 1)
    for (const b of f.branches ?? []) {
      const bi = msgIdx.get(b.startId)
      if (bi != null && bi > s && bi <= e) branchAt.set(bi, (branchAt.get(bi) ?? 0) + 1)
    }
  }

  const headerBottom = SEQ.topPad + SEQ.headerH
  let y = headerBottom + SEQ.firstGap
  const rowY: number[] = []
  msgs.forEach((m, i) => {
    // Región sobre el mensaje: [ramas else/and][cabeceras de fragmento][mensaje]
    y += (branchAt.get(i) ?? 0) * SEQ.fragBranch + (startsAt.get(i) ?? 0) * SEQ.fragHeader
    rowY.push(y)
    const h = kindOf(m) === 'self' ? SEQ.selfRowH : SEQ.rowH
    y += h
    y += (endsAt.get(i) ?? 0) * SEQ.fragEndPad
  })
  const bodyBottom = y

  // ── Activaciones ──────────────────────────────────────────────────────────
  const stacks = new Map<string, { y1: number; depth: number }[]>()
  const activations: SeqActivationLayout[] = []
  const depthAt = (pid: string) => stacks.get(pid)?.length ?? 0
  const open = (pid: string, y1: number) => {
    const st = stacks.get(pid) ?? []
    st.push({ y1, depth: st.length })
    stacks.set(pid, st)
  }
  const close = (pid: string, y2: number) => {
    const st = stacks.get(pid)
    const top = st?.pop()
    if (top) activations.push({ participantId: pid, x: cx[index.get(pid)!] - SEQ.actW / 2 + top.depth * 4, y1: top.y1, y2, depth: top.depth })
  }

  const messages: SeqMessageLayout[] = []
  msgs.forEach((m, i) => {
    const k = kindOf(m)
    const a = index.get(m.from)!
    const b = index.get(m.to)!
    const my = rowY[i]
    const edgeX = (pid: string, toward: number) => {
      const d = depthAt(pid)
      const base = cx[index.get(pid)!]
      if (d === 0) return base
      const half = SEQ.actW / 2 + (d - 1) * 4
      return toward > base ? base + half : base - half
    }
    if (k === 'self') {
      const x0 = edgeX(m.from, Infinity)
      const loopW = SEQ.selfLoopW
      messages.push({
        id: m.id, kind: k, label: m.label ?? '', from: m.from, to: m.to, y: my, x1: x0, x2: x0,
        self: { x: x0, y1: my - SEQ.selfLoopH / 2 + 4, y2: my + SEQ.selfLoopH / 2 + 4, width: loopW },
        labelX: x0 + loopW + 8, labelY: my - SEQ.selfLoopH / 2 + 2,
      })
      if (m.activate) open(m.from, my + 4)
      if (m.deactivate) close(m.from, my + 16)
      return
    }
    // Retorno: desactiva el emisor antes de dibujar (la flecha sale del borde de la barra)
    const x1 = edgeX(m.from, cx[b])
    const shouldActivate = m.activate ?? k === 'sync'
    const shouldDeactivate = m.deactivate ?? k === 'return'
    if (shouldDeactivate) close(m.from, my)
    if (shouldActivate) open(m.to, my)
    const x2 = edgeX(m.to, cx[a])
    messages.push({ id: m.id, kind: k, label: m.label ?? '', from: m.from, to: m.to, y: my, x1, x2, labelX: (x1 + x2) / 2, labelY: my - 7 })
  })
  for (const pid of [...stacks.keys()]) while (depthAt(pid) > 0) close(pid, bodyBottom - 8)
  activations.sort((p, q) => p.y1 - q.y1 || p.depth - q.depth)

  // ── Fragmentos ────────────────────────────────────────────────────────────
  const fragments: SeqFragmentLayout[] = frags.map(({ f, s, e }, i) => {
    const depth = fragDepth(i)
    const involved = new Set<number>()
    for (let k = s; k <= e; k++) {
      involved.add(index.get(msgs[k].from)!)
      involved.add(index.get(msgs[k].to)!)
    }
    let xl = Math.min(...[...involved].map((p) => cx[p]))
    let xr = Math.max(...[...involved].map((p) => cx[p]))
    // Self y etiquetas dentro del rango
    for (let k = s; k <= e; k++) {
      const ml = messages[k]
      if (ml.self) xr = Math.max(xr, ml.labelX + labelW(ml.label))
    }
    const header = (f.label ? labelW(`[${f.label}]`) : 0) + 56
    const pad = SEQ.fragPadX * (maxDepth - depth)
    xl -= pad + 24
    xr += pad + 24
    if (xr - xl < header) xr = xl + header
    const rowTop = (k: number) => rowY[k] - SEQ.rowH / 2
    // Cabeceras apiladas sobre el mensaje inicial: el más externo arriba
    const startCount = startsAt.get(s) ?? 1
    const outerRank = frags.filter((o, j) => j !== i && o.s === s && fragDepth(j) < depth).length
    const yTop = rowTop(s) - (startCount - outerRank) * SEQ.fragHeader + 4
    const innerRank = frags.filter((o, j) => j !== i && o.e === e && fragDepth(j) > depth).length
    const lastH = kindOf(msgs[e]) === 'self' ? SEQ.selfRowH : SEQ.rowH
    const yBottom = rowTop(e) + lastH + (innerRank + 1) * SEQ.fragEndPad - 4
    const branches = (f.branches ?? [])
      .map((b) => ({ label: b.label, i: msgIdx.get(b.startId) }))
      .filter((b): b is { label: string | undefined; i: number } => b.i != null && b.i > s && b.i <= e)
      .map((b) => ({ label: b.label, y: rowTop(b.i) - (startsAt.get(b.i) ?? 0) * SEQ.fragHeader - SEQ.fragBranch + 4 }))
    return { id: f.id, kind: f.kind, label: f.label, x: xl, y: yTop, width: xr - xl, height: yBottom - yTop, depth, branches }
  })

  const lastCx = cx.length ? cx[cx.length - 1] + widths[widths.length - 1] / 2 : 200
  const fragRight = fragments.reduce((m, f) => Math.max(m, f.x + f.width), 0)
  const msgRight = messages.reduce((mx, m) => Math.max(mx, m.self ? m.labelX + labelW(m.label) : 0), 0)
  const width = Math.ceil(Math.max(lastCx + offsetX, fragRight + 8, msgRight + 8))
  const height = Math.ceil(bodyBottom + SEQ.bottomPad)

  const participants: SeqParticipantBox[] = parts.map((p, i) => ({
    id: p.id, label: p.label, kind: p.kind, cx: cx[i], x: cx[i] - widths[i] / 2, y: SEQ.topPad, width: widths[i], height: SEQ.headerH,
  }))
  const lifelines = participants.map((p) => ({ id: p.id, x: p.cx, y1: headerBottom, y2: bodyBottom + 8 }))
  return { participants, lifelines, messages, activations, fragments, width, height }
}

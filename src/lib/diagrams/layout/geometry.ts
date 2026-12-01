/**
 * Geometría compartida entre layout y render: tamaños de nodo y anclas de puerto.
 * Medición de texto determinista (sin DOM) para que layout, tests y export coincidan.
 */
import type { DiagramDocument, DiagramNode, DiagramRow, DiagramType, Point, PortSide } from '../types'

export const GRID = 8
export const ROW_H = 24
export const HEADER_H = 36
export const STRIPE_H = 2
export const CARD_RADIUS = 8
export const GROUP_PAD = 16
export const GROUP_TAB_H = 24

const SANS_EM = 0.56
const MONO_EM = 0.6

export function textWidth(text: string, size = 12, mono = false): number {
  let w = 0
  for (const ch of text) {
    if (mono) w += MONO_EM
    else if (/[ilI.,:;'|!]/.test(ch)) w += 0.3
    else if (/[mwMW@]/.test(ch)) w += 0.85
    else if (/[A-Z]/.test(ch)) w += 0.66
    else w += SANS_EM
  }
  return Math.ceil(w * size)
}

export const snap = (n: number, g = GRID): number => Math.round(n / g) * g

/** Filas visibles (colapso Solo PK/FK). */
export function visibleRows(node: DiagramNode): DiagramRow[] {
  const rows = node.rows ?? []
  if (!node.collapsed) return rows
  return rows.filter((r) => r.badges?.includes('PK') || r.badges?.includes('FK'))
}

export function hiddenRowCount(node: DiagramNode): number {
  return (node.rows?.length ?? 0) - visibleRows(node).length
}

export function usesRows(type: DiagramType): boolean {
  return type === 'er' || type === 'class' || type === 'lineage' || type === 'deps'
}

function rowText(r: DiagramRow, type: DiagramType): { left: string; right: string } {
  if (type === 'class') {
    return { left: `${r.visibility ?? ''}${r.name}`, right: r.type ?? '' }
  }
  return { left: r.name, right: r.type ?? '' }
}

/** Tamaño intrínseco de un nodo según su tipo y forma. */
export function measureNode(node: DiagramNode, type: DiagramType): { width: number; height: number } {
  if (node.width && node.height && !usesRows(type)) return { width: node.width, height: node.height }
  switch (type) {
    case 'er':
    case 'class':
    case 'lineage':
    case 'deps': {
      const rows = visibleRows(node)
      let w = textWidth(node.label, 13) + 64
      if (node.subtitle) w = Math.max(w, textWidth(node.subtitle, 10.5, true) + 64)
      for (const r of rows) {
        const t = rowText(r, type)
        const badges = (r.badges?.length ?? 0) * 24 + (r.spatial ? 56 : 0)
        w = Math.max(w, 24 + badges + textWidth(t.left, 12, true) + 24 + textWidth(t.right, 11, true) + 16)
      }
      const hidden = hiddenRowCount(node)
      const footer = node.collapsed && hidden > 0 ? ROW_H : 0
      const sections = type === 'class' && rows.some((r) => r.section === 'methods') && rows.some((r) => r.section !== 'methods') ? 9 : 0
      const minW = type === 'er' || type === 'class' ? 200 : 168
      const body = rows.length ? rows.length * ROW_H + 8 : 0
      return { width: snap(Math.max(minW, w) + 4), height: STRIPE_H + HEADER_H + body + footer + sections }
    }
    case 'flow': {
      const shape = node.shape ?? 'process'
      const tw = textWidth(node.label, 13)
      if (shape === 'decision') {
        const s = Math.max(96, tw + 56)
        return { width: snap(s), height: snap(Math.max(72, s * 0.62)) }
      }
      if (shape === 'terminal') return { width: snap(Math.max(112, tw + 40)), height: 40 }
      if (shape === 'io') return { width: snap(Math.max(136, tw + 56)), height: 44 }
      return { width: snap(Math.max(128, tw + 36)), height: 44 }
    }
    case 'state': {
      const shape = node.shape ?? 'state'
      if (shape === 'initial') return { width: 16, height: 16 }
      if (shape === 'final') return { width: 24, height: 24 }
      if (shape === 'choice') return { width: 32, height: 32 }
      return { width: snap(Math.max(112, textWidth(node.label, 13) + 40)), height: 40 }
    }
    case 'architecture': {
      const w = Math.max(textWidth(node.label, 13), textWidth(node.subtitle ?? '', 10.5, true)) + 72
      return { width: snap(Math.max(176, w)), height: node.subtitle ? 56 : 48 }
    }
    default:
      return { width: 160, height: 48 }
  }
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export function nodeBox(node: DiagramNode, type: DiagramType): Box {
  const s = measureNode(node, type)
  return { x: node.x ?? 0, y: node.y ?? 0, width: s.width, height: s.height }
}

/** Y relativa del centro de la fila `rowId` (o null si no está visible). */
export function rowCenterY(node: DiagramNode, rowId: string, type: DiagramType): number | null {
  const rows = visibleRows(node)
  const i = rows.findIndex((r) => r.id === rowId)
  if (i < 0) return null
  let y = STRIPE_H + HEADER_H + 4 + i * ROW_H + ROW_H / 2
  if (type === 'class') {
    const firstMethod = rows.findIndex((r) => r.section === 'methods')
    if (firstMethod > 0 && i >= firstMethod) y += 9
  }
  return y
}

export interface Anchor extends Point {
  side: PortSide
}

/**
 * Ancla de una arista en un nodo. Con puerto (fila) → lado izquierdo/derecho alineado a la fila.
 * Sin puerto → lado del nodo que mira hacia `toward`.
 */
export function anchorFor(
  node: DiagramNode,
  type: DiagramType,
  portId: string | undefined,
  toward: Point,
  preferHorizontal = true,
  orient?: 'h' | 'v',
): Anchor {
  const b = nodeBox(node, type)
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  if (portId) {
    const ry = rowCenterY(node, portId, type)
    const y = ry == null ? b.y + STRIPE_H + HEADER_H / 2 : b.y + ry
    return toward.x >= cx ? { x: b.x + b.width, y, side: 'right' } : { x: b.x, y, side: 'left' }
  }
  const dx = toward.x - cx
  const dy = toward.y - cy
  const horizontal = orient ? orient === 'h' : preferHorizontal ? Math.abs(dx) * b.height >= Math.abs(dy) * b.width * 0.6 : Math.abs(dx) * b.height > Math.abs(dy) * b.width
  if (node.shape === 'initial' || node.shape === 'final') {
    const r = b.width / 2
    const len = Math.hypot(dx, dy) || 1
    const side: PortSide = horizontal ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'bottom' : 'top'
    return { x: cx + (dx / len) * r, y: cy + (dy / len) * r, side }
  }
  if (horizontal) return dx >= 0 ? { x: b.x + b.width, y: cy, side: 'right' } : { x: b.x, y: cy, side: 'left' }
  return dy >= 0 ? { x: cx, y: b.y + b.height, side: 'bottom' } : { x: cx, y: b.y, side: 'top' }
}

export function center(b: Box): Point {
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

/** Límites de todo el contenido (nodos, grupos, notas). */
export function contentBounds(doc: DiagramDocument): Box {
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  const add = (b: Box) => {
    x1 = Math.min(x1, b.x)
    y1 = Math.min(y1, b.y)
    x2 = Math.max(x2, b.x + b.width)
    y2 = Math.max(y2, b.y + b.height)
  }
  for (const n of doc.nodes) add(nodeBox(n, doc.type))
  for (const g of doc.groups) if (g.width && g.height) add({ x: g.x ?? 0, y: g.y ?? 0, width: g.width, height: g.height })
  for (const n of doc.notes) add({ x: n.x, y: n.y, width: n.width ?? 180, height: noteHeight(n.text, n.width ?? 180) })
  for (const e of doc.edges) for (const p of e.points ?? []) add({ x: p.x, y: p.y, width: 0, height: 0 })
  if (!isFinite(x1)) return { x: 0, y: 0, width: 400, height: 200 }
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

export function wrapText(text: string, maxWidth: number, size = 11.5): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/)) {
      const cand = line ? `${line} ${word}` : word
      if (textWidth(cand, size) > maxWidth && line) {
        out.push(line)
        line = word
      } else line = cand
    }
    out.push(line)
  }
  return out
}

export function noteHeight(text: string, width: number): number {
  return wrapText(text, width - 20).length * 16 + 18
}

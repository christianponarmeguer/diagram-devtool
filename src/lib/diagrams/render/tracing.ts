/** Path Tracing: cadena upstream + downstream de un nodo o arista. */
import type { DiagramDocument } from '../types'
import type { SelectionItem } from '../store'

export interface Trace {
  nodes: Set<string>
  edges: Set<string>
}

export function traceFrom(doc: DiagramDocument, item: SelectionItem | null): Trace | null {
  if (!item || (item.kind !== 'node' && item.kind !== 'edge')) return null
  const out = new Map<string, { edge: string; to: string }[]>()
  const inc = new Map<string, { edge: string; to: string }[]>()
  for (const e of doc.edges) {
    ;(out.get(e.source) ?? out.set(e.source, []).get(e.source)!).push({ edge: e.id, to: e.target })
    ;(inc.get(e.target) ?? inc.set(e.target, []).get(e.target)!).push({ edge: e.id, to: e.source })
  }
  const nodes = new Set<string>()
  const edges = new Set<string>()
  const walk = (start: string, adj: typeof out) => {
    const stack = [start]
    const seen = new Set<string>([start])
    while (stack.length) {
      const id = stack.pop()!
      nodes.add(id)
      for (const { edge, to } of adj.get(id) ?? []) {
        edges.add(edge)
        if (!seen.has(to)) {
          seen.add(to)
          stack.push(to)
        }
      }
    }
  }
  if (item.kind === 'node') {
    if (!doc.nodes.some((n) => n.id === item.id)) return null
    walk(item.id, out)
    walk(item.id, inc)
  } else {
    const e = doc.edges.find((x) => x.id === item.id)
    if (!e) return null
    edges.add(e.id)
    walk(e.target, out)
    walk(e.source, inc)
  }
  return { nodes, edges }
}

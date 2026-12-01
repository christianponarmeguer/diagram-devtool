/**
 * Persistencia: DiagramOut de DevTool (kind = 'dt-diagram', source = JSON) y bloques cercados
 * ```dt-diagram en Markdown. El resto del texto nunca se altera.
 */
import { parseDiagramDocument, serializeDiagram, type DiagramDocument } from '../types'
import { migrateMermaid } from '../live/mermaidMigrator'

export const DT_DIAGRAM_KIND = 'dt-diagram'

/** Forma mínima de DiagramOut (frontend/src/api/types.ts de DevTool). */
export interface DiagramOutLike {
  id: string
  kind: string
  title: string
  source: string
  line?: number | null
}

export const isDtDiagram = (d: Pick<DiagramOutLike, 'kind'>) => d.kind === DT_DIAGRAM_KIND

/** Mermaid legado: todo lo que no sea dt-diagram (DevTool usaba kinds como flowchart/er/sequence con source Mermaid). */
export const isLegacyMermaid = (d: Pick<DiagramOutLike, 'kind' | 'source'>) => !isDtDiagram(d) && /^\s*(%%|---|flowchart|graph|erDiagram|sequenceDiagram|stateDiagram|classDiagram)/m.test(d.source)

export function fromDiagramOut(d: DiagramOutLike): DiagramDocument {
  const doc = parseDiagramDocument(d.source)
  return d.title && d.title !== doc.title ? { ...doc, title: d.title } : doc
}

export function toDiagramOut(doc: DiagramDocument, id: string): DiagramOutLike {
  return { id, kind: DT_DIAGRAM_KIND, title: doc.title, source: serializeDiagram(doc) }
}

/** Convierte un DiagramOut Mermaid a dt-diagram (conserva id y título). */
export function migrateDiagramOut(d: DiagramOutLike): { out: DiagramOutLike; warnings: string[] } {
  const { doc, warnings } = migrateMermaid(d.source, d.title)
  doc.title = d.title || doc.title
  return { out: toDiagramOut(doc, d.id), warnings }
}

// ── Markdown ───────────────────────────────────────────────────────────────
export interface FencedBlock {
  index: number
  lang: string
  /** Offsets del bloque completo (incluye vallas) */
  start: number
  end: number
  body: string
}

const FENCE = /(^|\n)(`{3,}|~{3,})[ \t]*([\w-]+)?[^\n]*\n([\s\S]*?)\n\2[ \t]*(?=\n|$)/g

export function extractFencedBlocks(markdown: string, lang?: string): FencedBlock[] {
  const out: FencedBlock[] = []
  let i = 0
  for (const m of markdown.matchAll(FENCE)) {
    const l = m[3] ?? ''
    const start = (m.index ?? 0) + m[1].length
    const block = { index: i++, lang: l, start, end: start + m[0].length - m[1].length, body: m[4] }
    if (!lang || l === lang) out.push(block)
  }
  return out
}

/** Reemplaza el cuerpo del bloque ```dt-diagram número `index` (entre los dt-diagram) sin tocar lo demás. */
export function replaceDiagramBlock(markdown: string, index: number, doc: DiagramDocument): string {
  const blocks = extractFencedBlocks(markdown, DT_DIAGRAM_KIND)
  const b = blocks[index]
  if (!b) throw new Error(`No existe el bloque dt-diagram #${index}`)
  const fence = markdown.slice(b.start).match(/^(`{3,}|~{3,})/)![1]
  return markdown.slice(0, b.start) + `${fence}${DT_DIAGRAM_KIND}\n${serializeDiagram(doc)}\n${fence}` + markdown.slice(b.end)
}

export function insertDiagramBlock(markdown: string, doc: DiagramDocument, at = markdown.length): string {
  const before = markdown.slice(0, at)
  const sep = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : ''
  return `${before}${sep}\`\`\`${DT_DIAGRAM_KIND}\n${serializeDiagram(doc)}\n\`\`\`\n${markdown.slice(at)}`
}

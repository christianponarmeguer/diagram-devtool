/**
 * Exportación SVG: render estático del documento (sin selección/hover/cuadrícula), variables CSS
 * resueltas a hex según el tema, viewBox ajustado + padding y pie técnico opcional.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticDiagramContent } from '../render/StaticDiagram'
import { contentBounds, type Box } from '../layout/geometry'
import { layoutSequence } from '../layout/sequenceLayout'
import { routeAll } from '../render/EdgeLayer'
import { labelPosition } from '../render/paths'
import { textWidth } from '../layout/geometry'
import { FONT_MONO, THEMES, resolveCssVars, resolveLiveTokens, varMap, type TokenKey } from '../themes'
import type { DiagramDocument } from '../types'

export type ExportTheme = 'current' | 'light' | 'dark' | 'transparent'

export interface SvgExportOptions {
  theme: ExportTheme
  padding?: number
  footer?: boolean
  /** Elemento del que leer los tokens en tema "Actual" (por omisión <html>). */
  element?: Element
  /** CSS adicional (p. ej. @font-face embebidas) */
  fontCss?: string
  date?: Date
}

export interface SvgExportResult {
  svg: string
  width: number
  height: number
}

const FOOTER_H = 30

export function tokensFor(theme: ExportTheme, element?: Element): Record<TokenKey, string> {
  if (theme === 'light' || theme === 'dark') return THEMES[theme]
  const el = element ?? (typeof document !== 'undefined' ? document.documentElement : null)
  return el ? resolveLiveTokens(el) : THEMES.light
}

/** Límites reales del dibujo, incluidas las píldoras de etiqueta. */
export function exportBounds(doc: DiagramDocument): Box {
  if (doc.type === 'sequence') {
    const l = layoutSequence(doc.sequence ?? { participants: [], messages: [], fragments: [] })
    const base = { x: 0, y: 0, width: l.width, height: l.height }
    return mergeNotes(doc, base)
  }
  const b = contentBounds(doc)
  let x1 = b.x
  let y1 = b.y
  let x2 = b.x + b.width
  let y2 = b.y + b.height
  if (doc.options?.edgeLabels !== 'hidden') {
    for (const { edge, route, style } of routeAll(doc)) {
      for (const p of route.points) {
        x1 = Math.min(x1, p.x - 8)
        x2 = Math.max(x2, p.x + 8)
        y1 = Math.min(y1, p.y - 8)
        y2 = Math.max(y2, p.y + 8)
      }
      if (!edge.label) continue
      const w = textWidth(edge.label, 10.5, true) + 14
      const p = labelPosition(route, style.labelAnchor, w)
      x1 = Math.min(x1, p.x - w / 2)
      x2 = Math.max(x2, p.x + w / 2)
      y1 = Math.min(y1, p.y - 9)
      y2 = Math.max(y2, p.y + 9)
    }
  }
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

function mergeNotes(doc: DiagramDocument, b: Box): Box {
  if (!doc.notes.length) return b
  const c = contentBounds({ ...doc, nodes: [], edges: [], groups: [] })
  const x1 = Math.min(b.x, c.x)
  const y1 = Math.min(b.y, c.y)
  return { x: x1, y: y1, width: Math.max(b.x + b.width, c.x + c.width) - x1, height: Math.max(b.y + b.height, c.y + c.height) - y1 }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function buildExportSvg(doc: DiagramDocument, opts: SvgExportOptions): SvgExportResult {
  const pad = Math.max(0, opts.padding ?? 24)
  const b = exportBounds(doc)
  const width = Math.ceil(b.width + 2 * pad)
  const contentH = Math.ceil(b.height + 2 * pad)
  const height = contentH + (opts.footer ? FOOTER_H : 0)
  const vx = Math.floor(b.x - pad)
  const vy = Math.floor(b.y - pad)
  const tokens = tokensFor(opts.theme, opts.element)
  const body = renderToStaticMarkup(createElement(StaticDiagramContent, { doc, uid: 'dtx' }))
  const bg = opts.theme === 'transparent' ? '' : `<rect x="${vx}" y="${vy}" width="${width}" height="${height}" fill="var(--color-canvas)"/>`
  let footer = ''
  if (opts.footer) {
    const date = (opts.date ?? new Date()).toISOString().slice(0, 10)
    const fy = vy + contentH + FOOTER_H / 2
    footer =
      `<line x1="${vx + pad}" x2="${vx + width - pad}" y1="${vy + contentH}" y2="${vy + contentH}" stroke="var(--color-line)"/>` +
      `<text x="${vx + pad}" y="${fy}" dominant-baseline="central" font-family="${esc(FONT_MONO)}" font-size="10.5" fill="var(--color-muted)">` +
      `${esc(doc.title)} · ${esc(doc.type)} · esquema v${doc.version} · ${date}</text>` +
      `<text x="${vx + width - pad}" y="${fy}" text-anchor="end" dominant-baseline="central" font-family="${esc(FONT_MONO)}" font-size="10.5" fill="var(--color-muted)">DevTool Diagrams</text>`
  }
  const style = `<style>${opts.fontCss ?? ''} text{font-family:Inter,ui-sans-serif,system-ui,sans-serif}</style>`
  const raw =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${vx} ${vy} ${width} ${height}">` +
    `<title>${esc(doc.title)}</title>${style}${bg}${body}${footer}</svg>`
  return { svg: resolveCssVars(raw, varMap(tokens)), width, height }
}

export function fileSafe(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'diagrama'
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadSvg(doc: DiagramDocument, opts: SvgExportOptions) {
  const { svg } = buildExportSvg(doc, opts)
  downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${fileSafe(doc.title)}.svg`)
}

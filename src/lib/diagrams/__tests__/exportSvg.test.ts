import { buildExportSvg, exportBounds, fileSafe } from '../export/exportSvg'
import { layoutDiagram } from '../layout/elkLayout'
import { createTemplate } from '../templates'
import { THEMES } from '../themes'
import { DIAGRAM_TYPES, type DiagramDocument } from '../types'

const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml')
const bgRect = (dom: Document) => [...dom.documentElement.children].find((c) => c.tagName === 'rect') ?? null

describe('buildExportSvg', () => {
  let er: DiagramDocument
  beforeAll(async () => {
    er = await layoutDiagram(createTemplate('er'))
  })

  it('SVG válido, sin variables CSS y con colores hex del tema elegido', () => {
    for (const theme of ['dark', 'light'] as const) {
      const { svg } = buildExportSvg(er, { theme })
      expect(svg).not.toMatch(/var\(--/)
      const dom = parse(svg)
      expect(dom.querySelector('parsererror')).toBeNull()
      const bg = bgRect(dom)!
      expect(bg.getAttribute('fill')).toBe(THEMES[theme].canvas)
      expect(svg).toContain(THEMES[theme].card)
      expect(svg).toContain(THEMES[theme].edge)
      expect(svg).toContain(THEMES[theme].arrow)
    }
  })

  it('modo claro: conexiones #94A3B8 y puntas #64748B; bordes de tarjeta siguen #E2E8F0', () => {
    const { svg } = buildExportSvg(er, { theme: 'light' })
    expect(svg).toMatch(/stroke:#94A3B8;stroke-width:1.5/)
    expect(svg).toMatch(/stroke:#64748B/)
    expect(svg).toMatch(/stroke:#E2E8F0/)
  })

  it('viewBox ajustado al contenido + padding', () => {
    const b = exportBounds(er)
    const { svg, width, height } = buildExportSvg(er, { theme: 'dark', padding: 40 })
    const vb = parse(svg).documentElement.getAttribute('viewBox')!.split(' ').map(Number)
    expect(vb[0]).toBe(Math.floor(b.x - 40))
    expect(vb[1]).toBe(Math.floor(b.y - 40))
    expect(width).toBe(Math.ceil(b.width + 80))
    expect(height).toBe(Math.ceil(b.height + 80))
    expect(vb[2]).toBe(width)
    expect(vb[3]).toBe(height)
  })

  it('transparente: sin rectángulo de fondo; tema actual lee tokens del elemento', () => {
    const t = buildExportSvg(er, { theme: 'transparent' })
    expect(bgRect(parse(t.svg))).toBeNull()
    const el = document.createElement('div')
    el.style.setProperty('--color-canvas', '#123456')
    document.body.appendChild(el)
    const cur = buildExportSvg(er, { theme: 'current', element: el })
    expect(bgRect(parse(cur.svg))!.getAttribute('fill')).toBe('#123456')
  })

  it('pie técnico opcional con título, tipo, versión y fecha', () => {
    const plain = buildExportSvg(er, { theme: 'dark' })
    const withFooter = buildExportSvg(er, { theme: 'dark', footer: true, date: new Date('2026-12-01T12:00:00Z') })
    expect(withFooter.height).toBe(plain.height + 30)
    expect(withFooter.svg).toContain('Entidad-relación · er · esquema v1 · 2026-12-01')
  })

  it('no exporta estado de interacción (puertos, selección, cuadrícula)', () => {
    const { svg } = buildExportSvg(er, { theme: 'dark' })
    expect(svg).not.toContain('dt-port')
    expect(svg).not.toContain('-grid')
    expect(svg).not.toContain('dt-dim')
    // Puntas de flecha propias en <defs>
    expect(svg).toContain('dtx-crowsfoot-rest')
  })

  it('exporta los 8 tipos sin errores', async () => {
    for (const t of DIAGRAM_TYPES) {
      const doc = await layoutDiagram(createTemplate(t))
      const { svg, width, height } = buildExportSvg(doc, { theme: 'light' })
      expect(parse(svg).querySelector('parsererror')).toBeNull()
      expect(width).toBeGreaterThan(100)
      expect(height).toBeGreaterThan(50)
    }
  })

  it('escapa texto del usuario', () => {
    const doc = { ...er, title: 'a <b> & "c"', nodes: er.nodes.map((n, i) => (i ? n : { ...n, label: '<script>' })) }
    const { svg } = buildExportSvg(doc, { theme: 'dark', footer: true })
    expect(svg).not.toContain('<script>')
    expect(parse(svg).querySelector('parsererror')).toBeNull()
  })

  it('nombre de archivo seguro', () => {
    expect(fileSafe('Diagrama de facturación / v2')).toBe('Diagrama_de_facturacion_v2')
  })
})

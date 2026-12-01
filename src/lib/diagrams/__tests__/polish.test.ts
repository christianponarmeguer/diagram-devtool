import { layoutDiagram } from '../layout/elkLayout'
import { layoutSequence } from '../layout/sequenceLayout'
import { createTemplate } from '../templates'
import { routeAll } from '../render/EdgeLayer'
import { collapseJogs, orthogonalPoints } from '../render/paths'
import { nodeBox } from '../layout/geometry'
import type { DiagramDocument } from '../types'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { SequenceView } from '../render/nodes/SequenceView'

const center = (d: DiagramDocument, id: string) => {
  const b = nodeBox(d.nodes.find((n) => n.id === id)!, d.type)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

describe('v1.0.1 · micro-escalones', () => {
  it('ortogonal casi alineada (<6px) es recta', () => {
    expect(orthogonalPoints({ x: 0, y: 0, side: 'right' }, { x: 100, y: 4, side: 'left' })).toHaveLength(2)
    expect(orthogonalPoints({ x: 0, y: 0, side: 'bottom' }, { x: 5, y: 80, side: 'top' })).toHaveLength(2)
    expect(orthogonalPoints({ x: 0, y: 0, side: 'right' }, { x: 100, y: 20, side: 'left' })).toHaveLength(4)
    expect(collapseJogs([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 4 }, { x: 100, y: 4 }])).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }])
  })
  it('flow con carriles: nodos consecutivos del carril con el mismo centro Y y rutas rectas', async () => {
    const d = await layoutDiagram(createTemplate('flow'))
    expect(center(d, 'ini').y).toBe(center(d, 'cap').y)
    expect(center(d, 'tim').y).toBe(center(d, 'fin').y)
    const r = routeAll(d)
    for (const id of ['e1', 'e5']) expect(r.find((x) => x.edge.id === id)!.route.points).toHaveLength(2)
  })
  it('architecture sin escalones entre nodos casi alineados', async () => {
    const d = await layoutDiagram(createTemplate('architecture'))
    for (const { route } of routeAll(d)) {
      const p = route.points
      const dy = Math.abs(p[p.length - 1].y - p[0].y)
      if (dy > 0 && dy < 6) throw new Error(`escalón de ${dy}px`)
    }
  })
})

describe('v1.0.1 · rombos de decisión', () => {
  it('cada salida usa un vértice distinto', async () => {
    const d = await layoutDiagram(createTemplate('flow'))
    const outs = routeAll(d).filter((r) => r.edge.source === 'val')
    expect(outs).toHaveLength(2)
    expect(new Set(outs.map((o) => o.route.a.side)).size).toBe(2)
    const b = nodeBox(d.nodes.find((n) => n.id === 'val')!, d.type)
    for (const o of outs) {
      const vertex = [
        { x: b.x + b.width / 2, y: b.y },
        { x: b.x + b.width, y: b.y + b.height / 2 },
        { x: b.x + b.width / 2, y: b.y + b.height },
        { x: b.x, y: b.y + b.height / 2 },
      ].some((v) => Math.abs(v.x - o.route.a.x) < 0.5 && Math.abs(v.y - o.route.a.y) < 0.5)
      expect(vertex).toBe(true)
    }
    // La entrada no comparte vértice con las salidas
    const inn = routeAll(d).find((r) => r.edge.target === 'val')!
    expect(outs.map((o) => o.route.a.side)).not.toContain(inn.route.b.side)
  })
})

describe('v1.0.1 · etiquetas', () => {
  it('guardas de fragmento no se cruzan con barras de activación', () => {
    const l = layoutSequence(createTemplate('sequence').sequence!)
    const html = renderToStaticMarkup(createElement('svg', null, createElement(SequenceView, { layout: l, uid: 't', selected: new Set<string>(), traced: null, editMode: false })))
    const rects = [...html.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="17"/g)].map((m) => m.slice(1).map(Number))
    expect(rects.length).toBeGreaterThanOrEqual(2)
    for (const [x, y, w] of rects) for (const a of l.activations) expect(a.x < x + w && a.x + 10 > x && a.y1 < y + 17 && a.y2 > y).toBe(false)
  })
})

describe('v1.0.1 · convergencia er', () => {
  it('dos FK al mismo puerto llegan separadas, con etiquetas en su origen', async () => {
    const d = await layoutDiagram(createTemplate('er'))
    const [a, b] = routeAll(d).filter((r) => r.edge.target === 'cliente')
    expect(Math.abs(a.route.b.y - b.route.b.y)).toBeGreaterThanOrEqual(8)
    expect(a.style.labelAnchor).toBe('source')
    // Tramos verticales medios distintos
    const midX = (pts: { x: number }[]) => pts[1].x
    expect(midX(a.route.points)).not.toBe(midX(b.route.points))
  })
})

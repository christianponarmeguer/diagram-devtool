import { createDiagramStore } from '../store'
import { layoutDiagram } from '../layout/elkLayout'
import { createTemplate } from '../templates'
import { DIAGRAM_TYPES, parseDiagramDocument, serializeDiagram } from '../types'
import { nodeBox } from '../layout/geometry'
import { orthogonalPoints, roundedPath } from '../render/paths'
import { traceFrom } from '../render/tracing'
import { computeGuides } from '../render/OverlayLayer'
import * as A from '../editor/actions'
import { extractFencedBlocks, insertDiagramBlock, replaceDiagramBlock, fromDiagramOut, toDiagramOut, isLegacyMermaid } from '../docs/persistence'

describe('layout (elkjs)', () => {
  it('posiciona las 8 plantillas sin solapes', async () => {
    for (const t of DIAGRAM_TYPES.filter((x) => x !== 'sequence')) {
      const d = await layoutDiagram(createTemplate(t))
      const boxes = d.nodes.map((n) => nodeBox(n, d.type))
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]
          const b = boxes[j]
          const overlap = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
          expect(overlap, `${t}: ${d.nodes[i].id} vs ${d.nodes[j].id}`).toBe(false)
        }
    }
  })
  it('respeta nodos pinned y Auto-ordenar (force) los libera', async () => {
    const base = await layoutDiagram(createTemplate('deps'))
    const pinned = { ...base, nodes: base.nodes.map((n) => (n.id === 'f' ? { ...n, x: 2000, y: 1000, pinned: true } : { ...n, x: undefined, y: undefined })) }
    const out = await layoutDiagram(pinned)
    expect(out.nodes.find((n) => n.id === 'f')).toMatchObject({ x: 2000, y: 1000 })
    const forced = await layoutDiagram(pinned, { force: true })
    expect(forced.nodes.find((n) => n.id === 'f')!.x).not.toBe(2000)
    expect(forced.nodes.every((n) => !n.pinned)).toBe(true)
  })
  it('zonas anidadas envuelven a sus hijos', async () => {
    const d = await layoutDiagram(createTemplate('architecture'))
    const vpc = d.groups.find((g) => g.id === 'vpc')!
    const data = d.groups.find((g) => g.id === 'data')!
    expect(data.x!).toBeGreaterThan(vpc.x!)
    expect(data.x! + data.width!).toBeLessThan(vpc.x! + vpc.width!)
    const pg = nodeBox(d.nodes.find((n) => n.id === 'pg')!, d.type)
    expect(pg.x).toBeGreaterThan(data.x!)
    expect(pg.y + pg.height).toBeLessThan(data.y! + data.height!)
  })
})

describe('store', () => {
  it('commit/undo/redo y transacciones de arrastre en un solo paso', () => {
    const s = createDiagramStore(createTemplate('flow'))
    const d0 = s.getState().doc
    s.commit((d) => A.setLabel(d, { kind: 'node', id: 'ini' }, 'Arranque'))
    expect(s.getState().doc.nodes[0].label).toBe('Arranque')
    s.beginTransaction()
    s.preview(A.moveNodes(s.getState().doc, new Map([['ini', { x: 8, y: 8 }]])))
    s.preview(A.moveNodes(s.getState().doc, new Map([['ini', { x: 16, y: 16 }]])))
    s.endTransaction()
    expect(s.getState().past).toHaveLength(2)
    s.undo()
    expect(s.getState().doc.nodes[0].x).toBeUndefined()
    s.undo()
    expect(s.getState().doc).toBe(d0)
    s.redo()
    s.redo()
    expect(s.getState().doc.nodes[0]).toMatchObject({ x: 16, y: 16, pinned: true })
  })
})

describe('acciones de edición', () => {
  it('Tab crea hijo conectado sin encimarse; Enter crea hermano del mismo padre', async () => {
    const d = await layoutDiagram(createTemplate('flow'))
    const c = A.addChild(d, 'cap')!
    expect(c.doc.edges.some((e) => e.source === 'cap' && e.target === c.id)).toBe(true)
    const nb = nodeBox(c.doc.nodes.find((n) => n.id === c.id)!, d.type)
    for (const o of c.doc.nodes.filter((n) => n.id !== c.id)) {
      const ob = nodeBox(o, d.type)
      expect(nb.x < ob.x + ob.width && nb.x + nb.width > ob.x && nb.y < ob.y + ob.height && nb.y + nb.height > ob.y).toBe(false)
    }
    const s = A.addSibling(d, 'val')!
    expect(s.doc.edges.some((e) => e.source === 'cap' && e.target === s.id)).toBe(true)
  })
  it('borrar nodo elimina sus aristas y notas ancladas', () => {
    const d = A.addNote(createTemplate('deps'), 't').doc
    const out = A.deleteSelection(d, [{ kind: 'node', id: 't' }])
    expect(out.edges.some((e) => e.source === 't' || e.target === 't')).toBe(false)
    expect(out.notes).toHaveLength(0)
  })
  it('editar fila "nombre tipo" y conectar desde puerto FK en er', () => {
    let d = createTemplate('er')
    d = A.setLabel(d, { kind: 'row', id: 'factura', rowId: 'total' }, 'importe numeric(14,2)')
    expect(d.nodes[1].rows!.find((r) => r.id === 'total')).toMatchObject({ name: 'importe', type: 'numeric(14,2)' })
    d = A.connect(d, 'predio', 'factura', 'cliente_id', 'id')
    expect(d.edges.at(-1)).toMatchObject({ kind: 'fk', label: '1:N · cliente_id', sourcePort: 'cliente_id' })
  })
})

describe('rutas, tracing y guías', () => {
  it('ortogonal en Z y esquinas redondeadas r=6', () => {
    const pts = orthogonalPoints({ x: 0, y: 0, side: 'right' }, { x: 100, y: 50, side: 'left' })
    expect(pts.map(({ x, y }) => ({ x, y }))).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 50 }])
    expect(roundedPath(pts)).toContain('Q50,0 50,6')
  })
  it('path tracing: upstream + downstream', () => {
    const d = createTemplate('deps')
    const t = traceFrom(d, { kind: 'node', id: 'tg' })!
    expect(new Set(t.nodes)).toEqual(new Set(['tg', 't', 'f', 'py']))
    expect(t.edges.has('e1')).toBe(false)
  })
  it('smart guides: alinea bordes y mide distancia', () => {
    const g = computeGuides({ x: 103, y: 200, width: 100, height: 40 }, [{ x: 100, y: 0, width: 100, height: 40 }], 6)
    expect(g.dx).toBe(-3)
    expect(g.guides[0]).toMatchObject({ axis: 'x', pos: 100, distance: { value: 160 } })
  })
})

describe('persistencia', () => {
  it('serializa sin rutas derivadas y vuelve a parsear', async () => {
    const d = await layoutDiagram(createTemplate('state'))
    const json = serializeDiagram(d)
    expect(json).not.toContain('routeKey')
    expect(parseDiagramDocument(json).nodes).toHaveLength(d.nodes.length)
    expect(() => parseDiagramDocument('{"version":2,"type":"er"}')).toThrow(/Versión/)
  })
  it('DiagramOut dt-diagram y detección de Mermaid legado', () => {
    const out = toDiagramOut(createTemplate('flow'), 'd1')
    expect(out.kind).toBe('dt-diagram')
    expect(fromDiagramOut({ ...out, title: 'Otro' }).title).toBe('Otro')
    expect(isLegacyMermaid({ kind: 'flowchart', source: 'flowchart LR\n a-->b' })).toBe(true)
    expect(isLegacyMermaid(out)).toBe(false)
  })
  it('bloques ```dt-diagram en Markdown: insertar y reemplazar sin tocar el resto', () => {
    let md = '# Título\n\nTexto.\n\n```sql\nselect 1\n```\n'
    md = insertDiagramBlock(md, createTemplate('flow'))
    md = insertDiagramBlock(md, createTemplate('er'))
    expect(extractFencedBlocks(md, 'dt-diagram')).toHaveLength(2)
    const er2 = { ...createTemplate('er'), title: 'ER editado' }
    const out = replaceDiagramBlock(md, 1, er2)
    expect(out.startsWith('# Título\n\nTexto.\n\n```sql\nselect 1\n```\n')).toBe(true)
    const blocks = extractFencedBlocks(out, 'dt-diagram')
    expect(JSON.parse(blocks[0].body).type).toBe('flow')
    expect(JSON.parse(blocks[1].body).title).toBe('ER editado')
  })
})

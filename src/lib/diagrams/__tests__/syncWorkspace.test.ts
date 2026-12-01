import { applyLiveSelection, buildLiveDocument, liveClosure, pickerItems, syncLiveDocument, type WorkspaceSnapshot } from '../live/syncWorkspace'

const col = (name: string, type: string, o: Partial<{ pk: boolean; fk: boolean; nullable: boolean; unique: boolean }> = {}) => ({ name, type, pk: !!o.pk, fk: !!o.fk, nullable: o.nullable ?? !o.pk, unique: o.unique })

const snap = (): WorkspaceSnapshot => ({
  components: [
    { id: 'cliente', name: 'cliente', kind: 'TABLE' },
    { id: 'factura', name: 'factura', kind: 'TABLE', lock: { user: 'ana' } },
    { id: 'partida', name: 'partida', kind: 'TABLE' },
    { id: 'predio', name: 'predio', kind: 'TABLE', schema: 'catastro' },
    { id: 'v', name: 'v_saldos', kind: 'VIEW' },
  ],
  er: {
    nodes: [
      { id: 'cliente', data: { name: 'cliente', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('rfc', 'varchar(13)', { nullable: false, unique: true })] } },
      { id: 'factura', data: { name: 'factura', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('cliente_id', 'bigint', { fk: true, nullable: false })] } },
      { id: 'partida', data: { name: 'partida', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('factura_id', 'bigint', { fk: true })] } },
      { id: 'predio', data: { name: 'predio', schema: 'catastro', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('geom', 'geometry(MultiPolygon,4326)')] } },
      { id: 'v', data: { name: 'v_saldos', kind: 'view', columns: [{ ...col('total', 'expr'), from: [{ relation: 'factura', column: 'id' }] }] } },
    ],
    edges: [
      { id: 'cliente->factura', source: 'cliente', target: 'factura', data: { columns: ['cliente_id'], ref_columns: ['id'] } },
      { id: 'factura->partida', source: 'factura', target: 'partida', data: { columns: ['factura_id'], ref_columns: ['id'] } },
    ],
    flows: [{ id: 'f1', source: 'factura', target: 'v', data: { columns: ['id'] } }],
  },
  dependencies: [
    { source: 'factura', target: 'cliente', kind: 'fk' },
    { source: 'v', target: 'factura', kind: 'reads' },
  ],
})

describe('liveClosure', () => {
  const edges = [
    { source: 'b', target: 'a' },
    { source: 'c', target: 'b' },
    { source: 'd', target: 'c' },
  ]
  it('profundidad y dirección', () => {
    expect([...liveClosure(edges, ['b'], 0, 'both')]).toEqual(['b'])
    expect(new Set(liveClosure(edges, ['b'], 1, 'both'))).toEqual(new Set(['a', 'b', 'c']))
    expect(new Set(liveClosure(edges, ['c'], 1, 'upstream'))).toEqual(new Set(['c', 'b']))
    expect(new Set(liveClosure(edges, ['c'], -1, 'upstream'))).toEqual(new Set(['c', 'b', 'a']))
    expect(new Set(liveClosure(edges, ['a'], -1, 'downstream'))).toEqual(new Set(['a', 'b', 'c', 'd']))
  })
})

describe('buildLiveDocument (er)', () => {
  it('construye nodos con PK/FK/NN/UQ, PostGIS, bloqueo y FK hija → padre con puertos', () => {
    const doc = buildLiveDocument('er', snap(), { selection: ['factura'], depth: 1, direction: 'both' })
    expect(doc.live?.enabled).toBe(true)
    expect(new Set(doc.nodes.map((n) => n.id))).toEqual(new Set(['factura', 'cliente', 'partida', 'v']))
    const factura = doc.nodes.find((n) => n.id === 'factura')!
    expect(factura.lock).toEqual({ user: 'ana' })
    expect(factura.ref?.componentId).toBe('factura')
    expect(factura.rows!.find((r) => r.name === 'cliente_id')!.badges).toEqual(['FK', 'NN'])
    expect(doc.nodes.find((n) => n.id === 'cliente')!.rows!.find((r) => r.name === 'rfc')!.badges).toEqual(['UQ', 'NN'])
    const fk = doc.edges.find((e) => e.id === 'live:fk:cliente->factura')!
    expect(fk).toMatchObject({ source: 'factura', target: 'cliente', sourcePort: 'cliente_id', targetPort: 'id', label: '1:N · cliente_id', pattern: 'solid' })
    const opt = doc.edges.find((e) => e.id === 'live:fk:factura->partida')!
    expect(opt.pattern).toBe('dashed') // FK opcional
    expect(doc.edges.some((e) => e.kind === 'flow' && e.target === 'v')).toBe(true)
  })

  it('detecta columnas espaciales y su SRID', () => {
    const doc = buildLiveDocument('er', snap(), { selection: ['predio'], depth: 0, direction: 'both' })
    const geom = doc.nodes[0].rows!.find((r) => r.name === 'geom')!
    expect(geom.spatial).toEqual({ srid: 4326, geometry: 'MultiPolygon' })
  })
})

describe('syncLiveDocument (no destructivo)', () => {
  it('conserva posiciones, pinned, notas, grupos y estilos manuales; marca eliminados como stale', () => {
    let doc = buildLiveDocument('er', snap(), { selection: ['factura'], depth: 1, direction: 'both' })
    // Ediciones manuales del usuario
    doc.nodes = doc.nodes.map((n) => (n.id === 'factura' ? { ...n, x: 400, y: 80, pinned: true } : { ...n, x: 0, y: 0 }))
    doc.notes = [{ id: 'nota', text: 'Revisar índice', x: 10, y: 10, targetId: 'factura' }]
    doc.groups = [{ id: 'g', label: 'Facturación', kind: 'box' }]
    doc.edges = doc.edges.map((e) => (e.id === 'live:fk:cliente->factura' ? { ...e, geometry: 'bezier' as const } : e))
    doc.edges.push({ id: 'manual', source: 'factura', target: 'cliente', label: 'a mano' })

    // El workspace cambia: se borra partida, se renombra una columna, se libera el bloqueo
    const s2 = snap()
    s2.components = s2.components.filter((c) => c.id !== 'partida').map((c) => (c.id === 'factura' ? { ...c, lock: null } : c))
    s2.er!.nodes = s2.er!.nodes.filter((n) => n.id !== 'partida')
    s2.er!.edges = s2.er!.edges.filter((e) => e.id !== 'factura->partida')
    s2.er!.nodes.find((n) => n.id === 'factura')!.data.columns.push(col('folio', 'text'))

    const { doc: out, report } = syncLiveDocument(doc, s2)
    const factura = out.nodes.find((n) => n.id === 'factura')!
    expect(factura).toMatchObject({ x: 400, y: 80, pinned: true, lock: null })
    expect(factura.rows!.map((r) => r.name)).toContain('folio')
    const partida = out.nodes.find((n) => n.id === 'partida')!
    expect(partida.ref?.stale).toBe(true)
    expect(report.stale).toEqual(['partida'])
    expect(report.updated).toContain('factura')
    expect(out.notes).toEqual(doc.notes)
    expect(out.groups).toEqual(doc.groups)
    expect(out.edges.find((e) => e.id === 'live:fk:cliente->factura')!.geometry).toBe('bezier')
    expect(out.edges.find((e) => e.id === 'manual')).toBeDefined()
    // La arista hacia el nodo eliminado se conserva marcada
    expect(out.edges.find((e) => e.id === 'live:fk:factura->partida')!.stale).toBe(true)
  })

  it('agrega lo nuevo dentro del cierre y no toca documentos no vivos', () => {
    const doc = buildLiveDocument('er', snap(), { selection: ['cliente'], depth: 1, direction: 'downstream' })
    expect(new Set(doc.nodes.map((n) => n.id))).toEqual(new Set(['cliente', 'factura']))
    const s2 = snap()
    s2.components.push({ id: 'pago', name: 'pago', kind: 'TABLE' })
    s2.er!.nodes.push({ id: 'pago', data: { name: 'pago', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('cliente_id', 'bigint', { fk: true })] } })
    s2.er!.edges.push({ id: 'cliente->pago', source: 'cliente', target: 'pago', data: { columns: ['cliente_id'], ref_columns: ['id'] } })
    const { report } = syncLiveDocument(doc, s2)
    expect(report.added).toEqual(['pago'])
    const plain = { ...doc, live: undefined }
    expect(syncLiveDocument(plain, s2).doc.nodes).toHaveLength(2)
  })

  it('applyLiveSelection quita nodos vivos fuera de la nueva selección salvo los fijados', () => {
    let doc = buildLiveDocument('er', snap(), { selection: ['factura'], depth: 1, direction: 'both' })
    doc = { ...doc, nodes: doc.nodes.map((n) => (n.id === 'partida' ? { ...n, pinned: true, x: 1, y: 1 } : n)) }
    const out = applyLiveSelection(doc, snap(), { selection: ['cliente'], depth: 0, direction: 'both' })
    expect(new Set(out.nodes.map((n) => n.id))).toEqual(new Set(['cliente', 'partida']))
  })
})

describe('deps / lineage / class', () => {
  it('deps usa el grafo de dependencias con etiquetas en español', () => {
    const doc = buildLiveDocument('deps', snap(), { selection: ['factura'], depth: 1, direction: 'both' })
    expect(new Set(doc.nodes.map((n) => n.id))).toEqual(new Set(['factura', 'cliente', 'v']))
    expect(doc.edges.find((e) => e.source === 'v')!.label).toBe('lee')
    expect(doc.nodes.find((n) => n.id === 'v')!.kind).toBe('view')
  })
  it('lineage conecta columnas origen → vista por puerto', () => {
    const doc = buildLiveDocument('lineage', snap(), { selection: ['v'], depth: 1, direction: 'upstream' })
    const e = doc.edges.find((x) => x.target === 'v')!
    expect(e).toMatchObject({ source: 'factura', sourcePort: 'id', targetPort: 'total' })
  })
  it('class: herencia e implementación', () => {
    const s = snap()
    s.classes = [
      { id: 'A', name: 'Animal', kind: 'abstract', attributes: [{ name: 'nombre', type: 'str' }], methods: [] },
      { id: 'I', name: 'Comparable', kind: 'interface', attributes: [], methods: [{ name: 'cmp()', type: 'int' }] },
      { id: 'P', name: 'Perro', attributes: [], methods: [], extends: ['Animal'], implements: ['Comparable'] },
    ]
    const doc = buildLiveDocument('class', s, { selection: ['P'], depth: 1, direction: 'both' })
    expect(doc.edges.map((e) => e.kind).sort()).toEqual(['implement', 'inherit'])
    expect(pickerItems('class', s).map((i) => i.name)).toEqual(['Animal', 'Comparable', 'Perro'])
  })
})

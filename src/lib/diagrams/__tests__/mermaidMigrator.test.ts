import { convertMermaidBlocks, detectMermaidKind, migrateMermaid } from '../live/mermaidMigrator'
import { parseDiagramDocument } from '../types'

describe('migrateMermaid · flowchart', () => {
  it('formas, etiquetas, cadenas, &, punteadas, subgraph y descartes', () => {
    const { doc, warnings } = migrateMermaid(`flowchart LR
  A([Inicio]) --> B{¿RFC válido?}
  B -->|Sí| C[Timbrar] & D[(Log)]
  B -. No .-> E[/Error/]
  B -- reintentar --> A
  subgraph S [Sistema]
    C --> F((Fin))
  end
  style A fill:#f00
  classDef x fill:#000`)
    expect(doc.type).toBe('flow')
    expect(doc.options?.direction).toBe('RIGHT')
    const shape = Object.fromEntries(doc.nodes.map((n) => [n.id, n.shape]))
    expect(shape).toEqual({ A: 'terminal', B: 'decision', C: 'process', D: 'process', E: 'io', F: 'terminal' })
    expect(doc.nodes.find((n) => n.id === 'B')!.label).toBe('¿RFC válido?')
    const e = (s: string, t: string) => doc.edges.find((x) => x.source === s && x.target === t)!
    expect(e('B', 'C').label).toBe('Sí')
    expect(e('B', 'D').label).toBe('Sí')
    expect(e('B', 'E')).toMatchObject({ label: 'No', pattern: 'dashed' })
    expect(e('B', 'A').label).toBe('reintentar')
    expect(doc.groups).toEqual([{ id: 'sg_S', label: 'Sistema', kind: 'box', parentId: undefined }])
    expect(doc.nodes.find((n) => n.id === 'F')!.groupId).toBe('sg_S')
    expect(warnings.join(' ')).toMatch(/2 instrucciones/)
    expect(() => parseDiagramDocument(JSON.stringify(doc))).not.toThrow()
  })
  it('graph TD y enlaces sin flecha', () => {
    const { doc } = migrateMermaid('graph TD\n  a --- b\n  b ==> c')
    expect(doc.options?.direction).toBe('DOWN')
    expect(doc.edges[0].arrowEnd).toBe('none')
    expect(doc.edges[1].arrowEnd).toBeUndefined()
  })
})

describe('migrateMermaid · erDiagram', () => {
  it('entidades, atributos con PK/FK/UK, comentario y cardinalidad', () => {
    const { doc, warnings } = migrateMermaid(`erDiagram
  CLIENTE ||--o{ FACTURA : emite
  FACTURA ||--|| CFDI : timbra
  CLIENTE {
    bigint id PK
    varchar(13) rfc UK
  }
  FACTURA {
    bigint id PK
    bigint cliente_id FK "dueño"
    geometry(Point,4326) ubicacion
  }`)
    expect(warnings).toEqual([])
    expect(doc.nodes.map((n) => n.id)).toEqual(['CLIENTE', 'FACTURA', 'CFDI'])
    const f = doc.nodes.find((n) => n.id === 'FACTURA')!
    expect(f.rows!.map((r) => [r.name, r.badges])).toEqual([['id', ['PK']], ['cliente_id', ['FK']], ['ubicacion', []]])
    expect(f.rows![1].note).toBe('dueño')
    expect(f.rows![2].spatial).toEqual({ geometry: 'Point', srid: 4326 })
    expect(doc.edges[0]).toMatchObject({ source: 'FACTURA', target: 'CLIENTE', label: '1:N · emite', pattern: 'dashed' })
    expect(doc.edges[1]).toMatchObject({ label: '1:1 · timbra', arrowStart: 'one' })
  })
})

describe('migrateMermaid · sequenceDiagram', () => {
  it('participantes con alias, tipos de mensaje, activaciones, alt/else y notas', () => {
    const { doc, warnings } = migrateMermaid(`sequenceDiagram
  title Guardar componente
  actor U as Usuario
  participant API
  U->>+API: PUT /x
  API->>API: validar
  alt ok
    API-->>-U: 200
  else error
    API--)U: 422
  end
  loop reintentos
    U-xAPI: ping
  end
  Note over API: valida DDL`)
    expect(doc.title).toBe('Guardar componente')
    const s = doc.sequence!
    expect(s.participants).toEqual([{ id: 'U', label: 'Usuario', kind: 'actor' }, { id: 'API', label: 'API' }])
    expect(s.messages.map((m) => m.kind)).toEqual(['sync', 'self', 'return', 'async', 'async'])
    expect(s.messages[0].activate).toBe(true)
    expect(s.messages[2].deactivate).toBe(true)
    expect(s.fragments[0]).toMatchObject({ kind: 'alt', label: 'ok', startId: 'm3', endId: 'm4', branches: [{ label: 'error', startId: 'm4' }] })
    expect(s.fragments[1]).toMatchObject({ kind: 'loop', startId: 'm5', endId: 'm5' })
    expect(doc.notes).toHaveLength(1)
    expect(warnings.some((w) => w.includes('notas'))).toBe(true)
  })
})

describe('migrateMermaid · stateDiagram', () => {
  it('inicio/fin, etiquetas, alias, choice y estado compuesto', () => {
    const { doc } = migrateMermaid(`stateDiagram-v2
  [*] --> Borrador
  Borrador --> Revision : enviar
  state "En revisión" as Revision2
  state decide <<choice>>
  state Revision {
    [*] --> A
    A --> [*]
  }
  Revision --> decide
  decide --> [*] : [aprobado]`)
    const shapes = Object.fromEntries(doc.nodes.map((n) => [n.id, n.shape]))
    expect(shapes.__start_root).toBe('initial')
    expect(shapes.__end_root).toBe('final')
    expect(shapes.decide).toBe('choice')
    expect(doc.nodes.find((n) => n.id === 'Revision2')!.label).toBe('En revisión')
    expect(doc.groups.map((g) => g.id)).toEqual(['grp_Revision'])
    // Transiciones al compuesto van a su inicio/fin interno
    expect(doc.nodes.some((n) => n.id === 'Revision')).toBe(false)
    expect(doc.edges.find((e) => e.label === 'enviar')!.target).toBe('__start_grp_Revision')
    expect(doc.edges.find((e) => e.target === 'decide')!.source).toBe('__end_grp_Revision')
    expect(doc.edges.find((e) => e.label === '[aprobado]')!.target).toBe('__end_root')
  })
})

describe('migrateMermaid · classDiagram', () => {
  it('miembros, estereotipos y relaciones', () => {
    const { doc, warnings } = migrateMermaid(`classDiagram
  class Animal {
    <<abstract>>
    +String nombre
    -int edad
    +comer(x) bool
  }
  <<interface>> Repo
  Animal <|-- Perro
  Repo <|.. PerroRepo
  PerroRepo ..> Perro : usa
  Perro *-- Pata
  Perro : +ladrar() void`)
    expect(warnings).toEqual([])
    const a = doc.nodes.find((n) => n.id === 'Animal')!
    expect(a.kind).toBe('abstract')
    expect(a.rows!.map((r) => [r.visibility, r.name, r.type, r.section])).toEqual([
      ['+', 'nombre', 'String', 'attributes'],
      ['-', 'edad', 'int', 'attributes'],
      ['+', 'comer(x)', 'bool', 'methods'],
    ])
    expect(doc.nodes.find((n) => n.id === 'Repo')!.kind).toBe('interface')
    const e = (s: string, t: string) => doc.edges.find((x) => x.source === s && x.target === t)!
    expect(e('Perro', 'Animal').kind).toBe('inherit')
    expect(e('PerroRepo', 'Repo').kind).toBe('implement')
    expect(e('PerroRepo', 'Perro')).toMatchObject({ kind: 'dependency', pattern: 'dashed', label: 'usa' })
    expect(e('Perro', 'Pata').label).toBe('compone')
    expect(doc.nodes.find((n) => n.id === 'Perro')!.rows![0]).toMatchObject({ name: 'ladrar()', type: 'void', section: 'methods' })
  })
})

describe('utilidades', () => {
  it('detecta el tipo y rechaza lo no soportado', () => {
    expect(detectMermaidKind('%% c\n---\ntitle: x\n---\nsequenceDiagram')).toBe('sequence')
    expect(() => migrateMermaid('pie title X\n "a": 1')).toThrow(/no soportado/)
  })
  it('front-matter title', () => {
    expect(migrateMermaid('---\ntitle: Flujo de timbrado\n---\nflowchart LR\n a-->b').doc.title).toBe('Flujo de timbrado')
  })
  it('convierte bloques ```mermaid de Markdown sin tocar lo demás', () => {
    const md = 'Intro\n\n```mermaid\ngraph LR\n a-->b\n```\n\n```js\nconst x = 1\n```\n\n```mermaid\npie\n```\nFin'
    const r = convertMermaidBlocks(md)
    expect(r.converted).toBe(1)
    expect(r.failed).toEqual([{ index: 1, error: expect.stringMatching(/no soportado/) }])
    expect(r.markdown.startsWith('Intro\n\n```dt-diagram\n{')).toBe(true)
    expect(r.markdown).toContain('```js\nconst x = 1\n```')
    expect(r.markdown).toContain('```mermaid\npie\n```\nFin')
  })
})

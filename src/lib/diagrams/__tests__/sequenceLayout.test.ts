import { layoutSequence, SEQ } from '../layout/sequenceLayout'
import { createTemplate } from '../templates'
import type { SequenceSection } from '../types'

const seq = (s: Partial<SequenceSection>): SequenceSection => ({ participants: [], messages: [], fragments: [], ...s })

describe('layoutSequence', () => {
  it('ordena actores en X, sin solaparse, y lifelines bajo cada tarjeta', () => {
    const l = layoutSequence(createTemplate('sequence').sequence!)
    const xs = l.participants.map((p) => p.cx)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    for (let i = 1; i < l.participants.length; i++) {
      const a = l.participants[i - 1]
      const b = l.participants[i]
      expect(b.x).toBeGreaterThanOrEqual(a.x + a.width)
    }
    for (const ll of l.lifelines) {
      const p = l.participants.find((x) => x.id === ll.id)!
      expect(ll.x).toBe(p.cx)
      expect(ll.y1).toBe(p.y + p.height)
      expect(ll.y2).toBeGreaterThan(Math.max(...l.messages.map((m) => m.y)))
    }
  })

  it('los mensajes avanzan en Y y la etiqueta cabe entre actores', () => {
    const l = layoutSequence(
      seq({
        participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        messages: [
          { id: 'm1', from: 'a', to: 'b', kind: 'sync', label: 'una etiqueta bastante larga para forzar espacio' },
          { id: 'm2', from: 'b', to: 'a', kind: 'return', label: 'ok' },
        ],
      }),
    )
    expect(l.messages[1].y).toBeGreaterThan(l.messages[0].y)
    const gap = l.participants[1].cx - l.participants[0].cx
    expect(gap).toBeGreaterThan(300)
  })

  it('sync activa el destino y return lo desactiva; las flechas tocan el borde de la barra', () => {
    const l = layoutSequence(
      seq({
        participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        messages: [
          { id: 'm1', from: 'a', to: 'b', kind: 'sync' },
          { id: 'm2', from: 'b', to: 'a', kind: 'return' },
        ],
      }),
    )
    expect(l.activations).toHaveLength(1)
    const act = l.activations[0]
    expect(act.participantId).toBe('b')
    expect(act.y1).toBe(l.messages[0].y)
    expect(act.y2).toBe(l.messages[1].y)
    const bx = l.participants[1].cx
    expect(l.messages[0].x2).toBe(bx - SEQ.actW / 2) // llega al borde izquierdo de la barra
  })

  it('async no activa; activate/deactivate explícitos mandan', () => {
    const l = layoutSequence(
      seq({
        participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        messages: [
          { id: 'm1', from: 'a', to: 'b', kind: 'async' },
          { id: 'm2', from: 'a', to: 'b', kind: 'sync', activate: false },
          { id: 'm3', from: 'a', to: 'b', kind: 'async', activate: true },
        ],
      }),
    )
    expect(l.activations).toHaveLength(1)
    expect(l.activations[0].y1).toBe(l.messages[2].y)
  })

  it('activaciones anidadas se desplazan en X', () => {
    const l = layoutSequence(
      seq({
        participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        messages: [
          { id: 'm1', from: 'a', to: 'b', kind: 'sync' },
          { id: 'm2', from: 'a', to: 'b', kind: 'sync' },
          { id: 'm3', from: 'b', to: 'a', kind: 'return' },
          { id: 'm4', from: 'b', to: 'a', kind: 'return' },
        ],
      }),
    )
    const depths = l.activations.map((a) => a.depth).sort()
    expect(depths).toEqual([0, 1])
    const [outer, inner] = [...l.activations].sort((p, q) => p.depth - q.depth)
    expect(inner.x).toBeGreaterThan(outer.x)
    expect(inner.y1).toBeGreaterThan(outer.y1)
    expect(inner.y2).toBeLessThan(outer.y2)
  })

  it('self-message dibuja un bucle con más altura de fila', () => {
    const l = layoutSequence(
      seq({
        participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        messages: [
          { id: 'm1', from: 'a', to: 'a', kind: 'sync', label: 'validar' },
          { id: 'm2', from: 'a', to: 'b', kind: 'async' },
        ],
      }),
    )
    const m = l.messages[0]
    expect(m.kind).toBe('self')
    expect(m.self).toBeDefined()
    expect(l.messages[1].y - m.y).toBe(SEQ.selfRowH)
  })

  it('fragmentos alt/loop envuelven sus mensajes, anidados dentro del padre, con ramas else', () => {
    const l = layoutSequence(
      seq({
        participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
        messages: [
          { id: 'm1', from: 'a', to: 'b', kind: 'sync' },
          { id: 'm2', from: 'b', to: 'c', kind: 'sync' },
          { id: 'm3', from: 'c', to: 'b', kind: 'return' },
          { id: 'm4', from: 'b', to: 'a', kind: 'return' },
        ],
        fragments: [
          { id: 'outer', kind: 'alt', label: 'ok', startId: 'm1', endId: 'm4', branches: [{ label: 'error', startId: 'm4' }] },
          { id: 'inner', kind: 'loop', label: 'por cada fila', startId: 'm2', endId: 'm3' },
        ],
      }),
    )
    const outer = l.fragments.find((f) => f.id === 'outer')!
    const inner = l.fragments.find((f) => f.id === 'inner')!
    const msg = (id: string) => l.messages.find((m) => m.id === id)!
    expect(outer.y).toBeLessThan(msg('m1').y)
    expect(outer.y + outer.height).toBeGreaterThan(msg('m4').y)
    expect(inner.y).toBeGreaterThan(outer.y)
    expect(inner.y + inner.height).toBeLessThan(outer.y + outer.height)
    expect(inner.x).toBeGreaterThan(outer.x)
    expect(inner.x + inner.width).toBeLessThan(outer.x + outer.width)
    expect(inner.depth).toBe(1)
    expect(outer.branches).toHaveLength(1)
    expect(outer.branches[0].y).toBeGreaterThan(msg('m3').y)
    expect(outer.branches[0].y).toBeLessThan(msg('m4').y)
  })

  it('ignora mensajes con participantes inexistentes y fragmentos rotos', () => {
    const l = layoutSequence(
      seq({
        participants: [{ id: 'a', label: 'A' }],
        messages: [{ id: 'm1', from: 'a', to: 'zz', kind: 'sync' }],
        fragments: [{ id: 'f', kind: 'opt', startId: 'm1', endId: 'm1' }],
      }),
    )
    expect(l.messages).toHaveLength(0)
    expect(l.fragments).toHaveLength(0)
    expect(l.width).toBeGreaterThan(0)
  })
})

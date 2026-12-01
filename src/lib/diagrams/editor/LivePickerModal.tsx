/** Selector del subconjunto del proyecto (tablas/componentes), profundidad y dirección para el modo vivo. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { v } from '../themes'
import type { DiagramType, LiveConfig } from '../types'
import { pickerItems, type WorkspaceSnapshot } from '../live/syncWorkspace'
import { TEMPLATE_LABEL } from '../templates'

export interface LivePickerModalProps {
  type: DiagramType
  snapshot: WorkspaceSnapshot
  initial?: Partial<LiveConfig>
  onConfirm: (config: Omit<LiveConfig, 'enabled'>) => void
  onClose: () => void
}

const KIND_ES: Record<string, string> = { table: 'Tablas', view: 'Vistas', matview: 'Vistas', source: 'Tablas', target: 'Vistas', trigger: 'Triggers', function: 'Funciones', file: 'Archivos', class: 'Clases', interface: 'Interfaces', abstract: 'Clases', enum: 'Enums' }

export function LivePickerModal({ type, snapshot, initial, onConfirm, onClose }: LivePickerModalProps) {
  const items = useMemo(() => pickerItems(type, snapshot), [type, snapshot])
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set(initial?.selection ?? []))
  const [depth, setDepth] = useState(initial?.depth ?? 1)
  const [direction, setDirection] = useState<LiveConfig['direction']>(initial?.direction ?? 'both')
  const [showLocks, setShowLocks] = useState(initial?.showLocks ?? true)
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => searchRef.current?.focus({ preventScroll: true }), [])

  const filtered = items.filter((i) => `${i.schema ?? ''}.${i.name}`.toLowerCase().includes(q.trim().toLowerCase()))
  const groups = new Map<string, typeof filtered>()
  for (const i of filtered) {
    const k = KIND_ES[i.kind] ?? i.kind
    ;(groups.get(k) ?? groups.set(k, []).get(k)!).push(i)
  }
  const toggle = (id: string) => setSel((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgb(0 0 0 / 0.45)', display: 'grid', placeItems: 'center' }}
      onPointerDown={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="dt-popover" role="dialog" aria-modal="true" aria-label="Diagrama desde el esquema actual" style={{ width: 'min(520px, 92vw)', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }} onPointerDown={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: `1px solid ${v('border')}` }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Desde esquema actual (Vivo)</div>
            <div style={{ color: v('muted'), marginTop: 2 }}>{TEMPLATE_LABEL[type]} · se actualiza con el workspace</div>
          </div>
          <button type="button" className="dt-btn" aria-label="Cerrar" onClick={onClose}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        <div style={{ padding: '10px 14px', display: 'grid', gap: 10, borderBottom: `1px solid ${v('border')}` }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} strokeWidth={1.5} style={{ position: 'absolute', left: 8, top: 7, color: v('muted') }} />
            <input ref={searchRef} className="dt-input" style={{ width: '100%', paddingLeft: 28, boxSizing: 'border-box' }} placeholder="Buscar por nombre o esquema" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar componentes" />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <div className="dt-seg" role="group" aria-label="Qué mostrar">
              {(
                [
                  ['both', 'Todo lo relacionado'],
                  ['upstream', 'De qué depende'],
                  ['downstream', 'Quién la usa'],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={direction === id} onClick={() => setDirection(id)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="dt-seg" role="group" aria-label="Profundidad">
              {(
                [
                  [0, 'Solo elegidos'],
                  [1, 'Directas'],
                  [2, '2 niveles'],
                  [-1, 'Todas'],
                ] as const
              ).map(([d, label]) => (
                <button key={d} type="button" aria-pressed={depth === d} onClick={() => setDepth(d)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div style={{ overflow: 'auto', padding: '6px 6px', flex: 1, minHeight: 160 }}>
          {!items.length && <div style={{ padding: 16, color: v('muted') }}>El workspace no tiene componentes de este tipo.</div>}
          {[...groups.entries()].map(([k, list]) => (
            <div key={k} style={{ marginBottom: 6 }}>
              <div className="dt-label" style={{ padding: '6px 8px' }}>
                {k} · {list.length}
              </div>
              {list.map((i) => (
                <label key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px', borderRadius: 6, cursor: 'pointer', background: sel.has(i.id) ? v('accentBg') : undefined }}>
                  <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} style={{ accentColor: 'var(--color-accent)' }} />
                  <span className="dt-mono" style={{ fontSize: 12 }}>
                    {i.schema ? <span style={{ color: v('muted') }}>{i.schema}.</span> : null}
                    {i.name}
                  </span>
                </label>
              ))}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderTop: `1px solid ${v('border')}` }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={showLocks} onChange={(e) => setShowLocks(e.target.checked)} style={{ accentColor: 'var(--color-accent)' }} />
            Mostrar bloqueos en tiempo real (@usuario)
          </label>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="dt-btn" onClick={() => setSel(new Set(filtered.map((i) => i.id)))}>
              Todos
            </button>
            <button type="button" className="dt-btn dt-btn-primary" disabled={!sel.size} onClick={() => onConfirm({ selection: [...sel], depth, direction, showLocks })}>
              {`Insertar (${sel.size})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

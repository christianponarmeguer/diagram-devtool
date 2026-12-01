/** Mini-barra flotante sobre la arista seleccionada: patrón, geometría, punta (1 clic). */
import { Trash2, Type } from 'lucide-react'
import type { ArrowHead, EdgeDefaults, EdgeGeometry, EdgePattern, SeqMessageKind } from '../types'

const ICON = { width: 22, height: 14, viewBox: '0 0 22 14', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

const PATTERNS: { id: EdgePattern; label: string; dash?: string }[] = [
  { id: 'solid', label: 'Sólida' },
  { id: 'dashed', label: 'Discontinua', dash: '4 3' },
  { id: 'dotted', label: 'Punteada', dash: '1.5 2.5' },
]
const GEOMS: { id: EdgeGeometry; label: string; d: string }[] = [
  { id: 'orthogonal', label: 'Ortogonal', d: 'M2,11 H9 a2,2 0 0 0 2,-2 V5 a2,2 0 0 1 2,-2 H20' },
  { id: 'bezier', label: 'Bézier', d: 'M2,11 C11,11 11,3 20,3' },
  { id: 'straight', label: 'Recta', d: 'M2,11 L20,3' },
]
const HEADS: { id: ArrowHead; label: string; d: string; fill?: boolean }[] = [
  { id: 'chevron', label: 'Chevron', d: 'M2,7 H19 M14,3 L19,7 L14,11' },
  { id: 'triangle-filled', label: 'Triángulo relleno', d: 'M2,7 H14 M14,4 L20,7 L14,10 Z', fill: true },
  { id: 'triangle-hollow', label: 'Triángulo hueco (herencia)', d: 'M2,7 H13 M13,3 L20,7 L13,11 Z' },
  { id: 'crowsfoot', label: "Crow's foot (1:N)", d: 'M2,7 H20 M13,7 L20,3 M13,7 L20,11' },
  { id: 'none', label: 'Sin punta', d: 'M2,7 H20' },
]
const MSG_KINDS: { id: SeqMessageKind; label: string }[] = [
  { id: 'sync', label: 'Síncrono' },
  { id: 'async', label: 'Asíncrono' },
  { id: 'return', label: 'Retorno' },
]

export interface EdgeContextBarProps {
  x: number
  y: number
  style?: EdgeDefaults
  messageKind?: SeqMessageKind
  onPattern?: (p: EdgePattern) => void
  onGeometry?: (g: EdgeGeometry) => void
  onHead?: (h: ArrowHead) => void
  onMessageKind?: (k: SeqMessageKind) => void
  onEditLabel: () => void
  onDelete: () => void
}

export function EdgeContextBar({ x, y, style, messageKind, onPattern, onGeometry, onHead, onMessageKind, onEditLabel, onDelete }: EdgeContextBarProps) {
  return (
    <div
      className="dt-toolbar"
      role="toolbar"
      aria-label="Estilo de la conexión"
      style={{ position: 'absolute', left: x, top: y, transform: 'translate(-50%, calc(-100% - 14px))', borderRadius: 999, padding: '3px 6px', zIndex: 5 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {style && onPattern && (
        <>
          {PATTERNS.map((p) => (
            <button key={p.id} type="button" className="dt-btn" title={p.label} aria-label={p.label} aria-pressed={style.pattern === p.id} onClick={() => onPattern(p.id)}>
              <svg {...ICON}>
                <path d="M2,7 H20" strokeDasharray={p.dash} />
              </svg>
            </button>
          ))}
          <span className="dt-sep" />
          {GEOMS.map((g) => (
            <button key={g.id} type="button" className="dt-btn" title={g.label} aria-label={g.label} aria-pressed={style.geometry === g.id} onClick={() => onGeometry?.(g.id)}>
              <svg {...ICON}>
                <path d={g.d} />
              </svg>
            </button>
          ))}
          <span className="dt-sep" />
          {HEADS.map((h) => (
            <button key={h.id} type="button" className="dt-btn" title={h.label} aria-label={h.label} aria-pressed={style.arrowEnd === h.id} onClick={() => onHead?.(h.id)}>
              <svg {...ICON}>
                <path d={h.d} fill={h.fill ? 'currentColor' : 'none'} />
              </svg>
            </button>
          ))}
        </>
      )}
      {messageKind && onMessageKind && (
        <div className="dt-seg" role="group" aria-label="Tipo de mensaje">
          {MSG_KINDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={messageKind === k.id} onClick={() => onMessageKind(k.id)}>
              {k.label}
            </button>
          ))}
        </div>
      )}
      <span className="dt-sep" />
      <button type="button" className="dt-btn" title="Editar etiqueta (F2)" aria-label="Editar etiqueta" onClick={onEditLabel}>
        <Type size={14} strokeWidth={1.5} />
      </button>
      <button type="button" className="dt-btn" title="Eliminar (Supr)" aria-label="Eliminar conexión" onClick={onDelete}>
        <Trash2 size={14} strokeWidth={1.5} />
      </button>
    </div>
  )
}

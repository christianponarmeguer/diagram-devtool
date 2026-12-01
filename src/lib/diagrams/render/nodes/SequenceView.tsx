/** `sequence`: actores, lifelines, activaciones, mensajes rectos y fragmentos alt/opt/loop/par. */
import { User, Database, Layers, Server } from 'lucide-react'
import { FONT_MONO, v } from '../../themes'
import type { SequenceLayout } from '../../layout/sequenceLayout'
import { DASH, markerId } from '../EdgeLayer'
import { textWidth } from '../../layout/geometry'
import { textStyle } from './common'

export interface SequenceViewProps {
  layout: SequenceLayout
  uid: string
  selected: Set<string>
  /** Ids (mensajes y participantes) resaltados por hover */
  traced: Set<string> | null
  editMode: boolean
  onSelect?: (kind: 'participant' | 'message', id: string, ev: React.PointerEvent) => void
  onEditText?: (kind: 'participant' | 'message', id: string) => void
  onHover?: (id: string | null) => void
}

const PICON = { actor: User, database: Database, queue: Layers, service: Server } as const

export function SequenceView({ layout, uid, selected, traced, editMode, onSelect, onEditText, onHover }: SequenceViewProps) {
  const dimOf = (ids: string[]) => !!traced && !ids.some((i) => traced.has(i))
  return (
    <g className="dt-sequence">
      {/* Fragmentos (fondo) */}
      {layout.fragments.map((f) => (
        <g key={f.id} data-fragment-id={f.id}>
          <rect x={f.x} y={f.y} width={f.width} height={f.height} rx={6} style={{ fill: v('header'), fillOpacity: 0.55, stroke: v('border') }} />
          {f.branches.map((b, i) => (
            <line key={i} x1={f.x} x2={f.x + f.width} y1={b.y} y2={b.y} style={{ stroke: v('border'), strokeDasharray: '6 4' }} />
          ))}
        </g>
      ))}
      {/* Lifelines */}
      {layout.lifelines.map((l) => (
        <line key={l.id} x1={l.x} x2={l.x} y1={l.y1} y2={l.y2} className={dimOf([l.id]) ? 'dt-dim' : undefined} style={{ stroke: v('arrow'), strokeWidth: 1, strokeDasharray: '3 4' }} />
      ))}
      {/* Activaciones */}
      {layout.activations.map((a, i) => (
        <rect key={i} x={a.x} y={a.y1} width={10} height={Math.max(8, a.y2 - a.y1)} rx={2} className={dimOf([a.participantId]) ? 'dt-dim' : undefined} style={{ fill: v('header'), stroke: v('arrow'), strokeWidth: 1 }} />
      ))}
      {/* Etiquetas de fragmento (sobre lifelines y activaciones): fondo canvas, padding 2px 6px,
          desplazadas a la derecha de cualquier barra de activación que crucen */}
      {layout.fragments.map((f) => {
        const tw = textWidth(f.kind, 10.5, true) + 16
        const guard = (text: string, x0: number, y: number, key: string | number) => {
          const w = textWidth(text, 10.5, true) + 12
          const h = 17
          let x = x0
          for (let k = 0; k < 4; k++) {
            const hit = layout.activations.find((a) => a.x < x + w && a.x + 10 > x && a.y1 < y + h && a.y2 > y)
            if (!hit) break
            x = hit.x + 10 + 4
          }
          return (
            <g key={key}>
              <rect x={x} y={y} width={w} height={h} rx={4} style={{ fill: v('canvas'), stroke: v('border'), strokeWidth: 0.75 }} />
              <text x={x + 6} y={y + h / 2 + 0.5} dominantBaseline="central" style={textStyle(10.5, 'muted', 500, true)}>
                {text}
              </text>
            </g>
          )
        }
        return (
          <g key={`t-${f.id}`}>
            <path d={`M${f.x},${f.y + 6} a6,6 0 0 1 6,-6 H${f.x + tw} V${f.y + 13} l-6,6 H${f.x} Z`} style={{ fill: v('card'), stroke: v('border') }} />
            <text x={f.x + 8} y={f.y + 10} dominantBaseline="central" style={{ fontFamily: FONT_MONO, fontSize: 10.5, fontWeight: 700, fill: v('muted') }}>
              {f.kind}
            </text>
            {f.label && guard(`[${f.label}]`, f.x + tw + 4, f.y + 2, 'g')}
            {f.branches.map((b, i) => (b.label ? guard(`[${b.label}]`, f.x + 6, b.y + 3, i) : null))}
          </g>
        )
      })}
      {/* Mensajes */}
      {layout.messages.map((m) => {
        const hi = selected.has(m.id) || (traced?.has(m.id) ?? false)
        const dim = !!traced && !hi
        const state = hi ? 'hi' : 'rest'
        const head = m.kind === 'sync' ? 'triangle-filled' : 'chevron'
        const pattern = m.kind === 'return' ? 'dashed' : 'solid'
        const d = m.self
          ? `M${m.self.x},${m.self.y1} H${m.self.x + m.self.width} V${m.self.y2} H${m.self.x + 2}`
          : `M${m.x1},${m.y} L${m.x2},${m.y}`
        const lw = textWidth(m.label, 11.5) + 12
        return (
          <g
            key={m.id}
            data-msg-id={m.id}
            className={`dt-edge${dim ? ' dt-dim' : ''}`}
            style={{ cursor: editMode ? 'pointer' : 'default' }}
            onPointerDown={(e) => onSelect?.('message', m.id, e)}
            onDoubleClick={() => onEditText?.('message', m.id)}
            onPointerEnter={() => onHover?.(m.id)}
            onPointerLeave={() => onHover?.(null)}
          >
            <path d={d} style={{ fill: 'none', stroke: 'transparent', strokeWidth: 12 }} />
            <path d={d} style={{ fill: 'none', stroke: v('canvas'), strokeWidth: 5 }} />
            <path
              d={d}
              markerEnd={`url(#${markerId(uid, head, state)})`}
              style={{ fill: 'none', stroke: hi ? v('accent') : v('edge'), strokeWidth: hi ? 2 : 1.5, strokeDasharray: DASH[pattern], strokeLinejoin: 'round' }}
            />
            {m.label && (
              <>
                {!m.self && <rect x={m.labelX - lw / 2} y={m.labelY - 9} width={lw} height={15} rx={4} style={{ fill: v('canvas'), fillOpacity: 0.9 }} />}
                <text
                  x={m.labelX}
                  y={m.labelY}
                  textAnchor={m.self ? 'start' : 'middle'}
                  dominantBaseline="central"
                  style={{ ...textStyle(11.5, hi ? 'accent' : 'text', 500), fontFamily: m.label.includes('/') || m.label.includes('(') ? FONT_MONO : undefined }}
                >
                  {m.label}
                </text>
              </>
            )}
          </g>
        )
      })}
      {/* Tarjetas de actores */}
      {layout.participants.map((p) => {
        const I = p.kind ? PICON[p.kind as keyof typeof PICON] : undefined
        const sel = selected.has(p.id)
        const tw = textWidth(p.label, 13) + (I ? 20 : 0)
        const tx = p.cx - tw / 2
        return (
          <g
            key={p.id}
            data-participant-id={p.id}
            className={dimOf([p.id]) ? 'dt-dim' : undefined}
            style={{ cursor: editMode ? 'pointer' : 'default' }}
            onPointerDown={(e) => onSelect?.('participant', p.id, e)}
            onDoubleClick={() => onEditText?.('participant', p.id)}
            onPointerEnter={() => onHover?.(p.id)}
            onPointerLeave={() => onHover?.(null)}
          >
            <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={8} style={{ fill: v('card'), stroke: sel ? v('accent') : v('border'), strokeWidth: sel ? 1.5 : 1 }} />
            <rect x={p.x} y={p.y} width={p.width} height={2} rx={1} style={{ fill: v('table') }} />
            {I && <I x={tx} y={p.y + p.height / 2 - 7} size={14} strokeWidth={1.5} style={{ color: v('accent'), stroke: v('accent') }} />}
            <text x={tx + (I ? 20 : 0)} y={p.y + p.height / 2} dominantBaseline="central" style={textStyle(13, 'text', 600)}>
              {p.label}
            </text>
          </g>
        )
      })}
    </g>
  )
}

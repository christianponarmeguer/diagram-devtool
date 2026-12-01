/** Piezas compartidas por los renderers de nodo. */
import type { ComponentType, ReactNode } from 'react'
import { Box, Cpu, Database, Eye, FileCode, Globe, HardDrive, Layers, Lock, Server, SquareFunction, Table2, User, Zap } from 'lucide-react'
import { FONT_MONO, FONT_SANS, v, type TokenKey } from '../../themes'
import { CARD_RADIUS, rowCenterY, visibleRows, type Box as GBox } from '../../layout/geometry'
import type { DiagramNode, DiagramType } from '../../types'

export interface NodeRenderProps {
  node: DiagramNode
  type: DiagramType
  box: GBox
  uid: string
  selected: boolean
  /** En la cadena de Path Tracing */
  traced: boolean
  editMode: boolean
  showLocks: boolean
  onToggleCollapse?: (id: string) => void
}

type IconCmp = ComponentType<{ size?: number; x?: number; y?: number; strokeWidth?: number; style?: React.CSSProperties }>

export const KIND_ICON: Record<string, IconCmp> = {
  table: Table2,
  view: Eye,
  matview: Eye,
  trigger: Zap,
  function: SquareFunction,
  transform: SquareFunction,
  file: FileCode,
  source: Database,
  target: Table2,
  class: Box,
  api: Server,
  service: Cpu,
  database: Database,
  cache: Zap,
  user: User,
  queue: Layers,
  external: Globe,
  storage: HardDrive,
}

export const KIND_LABEL: Record<string, string> = {
  table: 'Tabla',
  view: 'Vista',
  matview: 'Vista mat.',
  trigger: 'Trigger',
  function: 'Función',
  file: 'Archivo',
  class: 'Clase',
  source: 'Origen',
  transform: 'Transformación',
  target: 'Destino',
}

export function Icon({ kind, x, y, size = 14, color }: { kind: string; x: number; y: number; size?: number; color: TokenKey }) {
  const I = KIND_ICON[kind] ?? Box
  return <I x={x} y={y} size={size} strokeWidth={1.5} style={{ color: v(color), stroke: v(color) }} />
}

/** Marco de tarjeta: fondo, franja superior de 2px recortada a las esquinas, borde y selección. */
export function CardFrame({ id, uid, w, h, stripe, selected, stale, children }: { id: string; uid: string; w: number; h: number; stripe?: TokenKey; selected: boolean; stale?: boolean; children?: ReactNode }) {
  const clip = `${uid}-clip-${id.replace(/[^\w-]/g, '_')}`
  return (
    <>
      <clipPath id={clip}>
        <rect width={w} height={h} rx={CARD_RADIUS} />
      </clipPath>
      <rect width={w} height={h} rx={CARD_RADIUS} style={{ fill: v('card') }} />
      <g clipPath={`url(#${clip})`}>
        {stripe && <rect width={w} height={2} style={{ fill: v(stripe) }} />}
        {children}
      </g>
      <rect
        width={w}
        height={h}
        rx={CARD_RADIUS}
        style={{ fill: 'none', stroke: selected ? v('accent') : v('border'), strokeWidth: selected ? 1.5 : 1, strokeDasharray: stale ? '4 3' : undefined }}
      />
      {selected && <rect x={-4} y={-4} width={w + 8} height={h + 8} rx={CARD_RADIUS + 3} style={{ fill: 'none', stroke: v('accent'), strokeOpacity: 0.28, strokeWidth: 3 }} />}
    </>
  )
}

export function Pill({ x, y, text, tone }: { x: number; y: number; text: string; tone: 'accent' | 'muted' | 'spatial' | 'locked' }) {
  const w = text.length * 5.6 + 8
  const fg: TokenKey = tone === 'accent' ? 'accent' : tone === 'spatial' ? 'spatial' : tone === 'locked' ? 'locked' : 'muted'
  return (
    <g transform={`translate(${x},${y - 7})`}>
      <rect width={w} height={14} rx={3} style={{ fill: tone === 'accent' ? v('accentBg') : v('header'), stroke: tone === 'muted' ? v('border') : 'none' }} />
      <text x={w / 2} y={7.5} dominantBaseline="central" textAnchor="middle" style={{ fontFamily: FONT_MONO, fontSize: 9, fontWeight: 600, fill: v(fg) }}>
        {text}
      </text>
    </g>
  )
}

export const pillWidth = (text: string) => text.length * 5.6 + 8

export function LockBadge({ x, y, user }: { x: number; y: number; user: string }) {
  const label = `@${user}`
  const w = label.length * 6 + 24
  return (
    <g transform={`translate(${x - w},${y - 9})`}>
      <rect width={w} height={18} rx={9} style={{ fill: v('header'), stroke: v('locked'), strokeWidth: 1 }} />
      <Lock x={6} y={4} size={10} strokeWidth={1.75} style={{ color: v('locked'), stroke: v('locked') }} />
      <text x={19} y={9.5} dominantBaseline="central" style={{ fontFamily: FONT_MONO, fontSize: 9.5, fill: v('locked') }}>
        {label}
      </text>
    </g>
  )
}

/** Handles de conexión (modo edición): por fila o en los 4 lados. */
export function PortHandles({ node, type, w, h, rowPorts }: { node: DiagramNode; type: DiagramType; w: number; h: number; rowPorts: boolean }) {
  const handles: { x: number; y: number; row?: string }[] = []
  if (rowPorts && visibleRows(node).length) {
    for (const r of visibleRows(node)) {
      const y = rowCenterY(node, r.id, type)!
      handles.push({ x: 0, y, row: r.id }, { x: w, y, row: r.id })
    }
  } else {
    handles.push({ x: w / 2, y: 0 }, { x: w, y: h / 2 }, { x: w / 2, y: h }, { x: 0, y: h / 2 })
  }
  return (
    <g className="dt-ports">
      {handles.map((p, i) => (
        <circle
          key={i}
          className="dt-port"
          cx={p.x}
          cy={p.y}
          r={4}
          data-port-node={node.id}
          data-port-row={p.row}
          style={{ fill: v('card'), stroke: v('accent'), strokeWidth: 1.5, cursor: 'crosshair' }}
        />
      ))}
    </g>
  )
}

export const textStyle = (size: number, color: TokenKey, weight = 400, mono = false): React.CSSProperties => ({
  fontFamily: mono ? FONT_MONO : FONT_SANS,
  fontSize: size,
  fontWeight: weight,
  fill: v(color),
})

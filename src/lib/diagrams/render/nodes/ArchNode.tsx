/** `architecture` (C4 / Infra): tarjeta con ícono lucide, nombre y tecnología. */
import { v } from '../../themes'
import { CardFrame, Icon, LockBadge, PortHandles, textStyle, type NodeRenderProps } from './common'

export function ArchNode({ node, type, box, uid, selected, editMode, showLocks }: NodeRenderProps) {
  const w = box.width
  const h = box.height
  const icon = node.icon ?? 'service'
  const cy = h / 2
  return (
    <>
      <CardFrame id={node.id} uid={uid} w={w} h={h} selected={selected} stale={node.ref?.stale} />
      <rect x={10} y={cy - 14} width={28} height={28} rx={7} style={{ fill: v('accentBg') }} />
      <Icon kind={icon} x={17} y={cy - 7} size={14} color="accent" />
      <text x={48} y={node.subtitle ? cy - 7 : cy} dominantBaseline="central" style={textStyle(13, 'text', 600)}>
        {node.label}
      </text>
      {node.subtitle && (
        <text x={48} y={cy + 9} dominantBaseline="central" style={textStyle(10.5, 'muted', 400, true)}>
          {node.subtitle}
        </text>
      )}
      {node.lock && showLocks && <LockBadge x={w - 8} y={12} user={node.lock.user} />}
      {editMode && <PortHandles node={node} type={type} w={w} h={h} rowPorts={false} />}
    </>
  )
}

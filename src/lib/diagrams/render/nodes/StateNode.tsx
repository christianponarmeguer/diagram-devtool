/** `state`: círculo inicial relleno, doble círculo final, estados redondeados, elección en rombo. */
import { v } from '../../themes'
import { PortHandles, textStyle, type NodeRenderProps } from './common'

export function StateNode({ node, type, box, selected, editMode }: NodeRenderProps) {
  const w = box.width
  const h = box.height
  const shape = node.shape ?? 'state'
  const stroke = selected ? v('accent') : v('border')
  const ring = selected && <rect x={-4} y={-4} width={w + 8} height={h + 8} rx={(h + 8) / 2} style={{ fill: 'none', stroke: v('accent'), strokeOpacity: 0.28, strokeWidth: 3 }} />
  if (shape === 'initial') {
    return (
      <>
        <circle cx={w / 2} cy={h / 2} r={w / 2} style={{ fill: v('text') }} />
        {ring}
      </>
    )
  }
  if (shape === 'final') {
    return (
      <>
        <circle cx={w / 2} cy={h / 2} r={w / 2 - 0.75} style={{ fill: 'none', stroke: v('text'), strokeWidth: 1.5 }} />
        <circle cx={w / 2} cy={h / 2} r={w / 2 - 5} style={{ fill: v('text') }} />
        {ring}
      </>
    )
  }
  if (shape === 'choice') {
    return (
      <>
        <path d={`M${w / 2},0 L${w},${h / 2} L${w / 2},${h} L0,${h / 2} Z`} style={{ fill: v('header'), stroke, strokeWidth: 1.25 }} />
        {ring}
      </>
    )
  }
  return (
    <>
      <rect width={w} height={h} rx={12} style={{ fill: v('card'), stroke, strokeWidth: selected ? 1.5 : 1 }} />
      {selected && <rect x={-4} y={-4} width={w + 8} height={h + 8} rx={15} style={{ fill: 'none', stroke: v('accent'), strokeOpacity: 0.28, strokeWidth: 3 }} />}
      <text x={w / 2} y={h / 2} dominantBaseline="central" textAnchor="middle" style={textStyle(13, 'text', 500)}>
        {node.label}
      </text>
      {editMode && <PortHandles node={node} type={type} w={w} h={h} rowPorts={false} />}
    </>
  )
}

/** `flow`: inicio/fin en cápsula, proceso r=8, decisión en rombo, E/S en paralelogramo. */
import { v } from '../../themes'
import { PortHandles, textStyle, type NodeRenderProps } from './common'

export function FlowNode({ node, type, box, selected, editMode }: NodeRenderProps) {
  const w = box.width
  const h = box.height
  const shape = node.shape ?? 'process'
  const stroke = selected ? v('accent') : v('border')
  const sw = selected ? 1.5 : 1
  let body: React.ReactNode
  if (shape === 'decision') {
    const d = `M${w / 2},0 L${w},${h / 2} L${w / 2},${h} L0,${h / 2} Z`
    body = <path d={d} style={{ fill: v('header'), stroke, strokeWidth: sw, strokeLinejoin: 'round' }} />
  } else if (shape === 'io') {
    const k = 12
    body = <path d={`M${k},0 L${w},0 L${w - k},${h} L0,${h} Z`} style={{ fill: v('card'), stroke, strokeWidth: sw, strokeLinejoin: 'round' }} />
  } else {
    const rx = shape === 'terminal' ? Math.min(999, h / 2) : 8
    body = <rect width={w} height={h} rx={rx} style={{ fill: shape === 'terminal' ? v('header') : v('card'), stroke, strokeWidth: sw }} />
  }
  return (
    <>
      {body}
      {selected && (
        <rect x={-4} y={-4} width={w + 8} height={h + 8} rx={shape === 'terminal' ? (h + 8) / 2 : 11} style={{ fill: 'none', stroke: v('accent'), strokeOpacity: 0.28, strokeWidth: 3 }} />
      )}
      <text x={w / 2} y={h / 2} dominantBaseline="central" textAnchor="middle" style={textStyle(shape === 'decision' ? 12 : 13, 'text', shape === 'terminal' ? 600 : 500)}>
        {node.label}
      </text>
      {editMode && <PortHandles node={node} type={type} w={w} h={h} rowPorts={false} />}
    </>
  )
}

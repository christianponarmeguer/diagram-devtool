/** Render sin interacción (sin selección, hover, puertos ni cuadrícula): base de la exportación. */
import { MarkerDefs, EdgeLayer } from './EdgeLayer'
import { GroupLayer } from './GroupLayer'
import { OverlayLayer } from './OverlayLayer'
import { SequenceView } from './nodes/SequenceView'
import { ArchNode } from './nodes/ArchNode'
import { FlowNode } from './nodes/FlowNode'
import { LineageNode } from './nodes/LineageNode'
import { StateNode } from './nodes/StateNode'
import { TableNode } from './nodes/TableNode'
import { nodeBox } from '../layout/geometry'
import { layoutSequence } from '../layout/sequenceLayout'
import type { DiagramDocument } from '../types'
import type { NodeRenderProps } from './nodes/common'

const EMPTY = new Set<string>()

export function NodeView(p: NodeRenderProps) {
  switch (p.type) {
    case 'er':
    case 'class':
      return <TableNode {...p} />
    case 'lineage':
    case 'deps':
      return <LineageNode {...p} />
    case 'flow':
      return <FlowNode {...p} />
    case 'state':
      return <StateNode {...p} />
    case 'architecture':
      return <ArchNode {...p} />
    default:
      return null
  }
}

/** Contenido del diagrama en coordenadas de mundo (sin <svg> envolvente). */
export function StaticDiagramContent({ doc, uid = 'dtx', showLocks = false }: { doc: DiagramDocument; uid?: string; showLocks?: boolean }) {
  if (doc.type === 'sequence') {
    const layout = layoutSequence(doc.sequence ?? { participants: [], messages: [], fragments: [] })
    return (
      <>
        <defs>
          <MarkerDefs uid={uid} />
        </defs>
        <SequenceView layout={layout} uid={uid} selected={EMPTY} traced={null} editMode={false} />
        <OverlayLayer doc={doc} selected={EMPTY} guides={[]} connecting={null} zoom={1} editMode={false} />
      </>
    )
  }
  return (
    <>
      <defs>
        <MarkerDefs uid={uid} />
      </defs>
      <GroupLayer groups={doc.groups} selected={EMPTY} dim={false} editMode={false} />
      <EdgeLayer doc={doc} uid={uid} trace={null} selected={EMPTY} animateTrace={false} editMode={false} part="lines" />
      <g className="dt-nodes">
        {doc.nodes.map((n) => {
          const box = nodeBox(n, doc.type)
          return (
            <g key={n.id} transform={`translate(${box.x},${box.y})`}>
              <NodeView node={n} type={doc.type} box={box} uid={uid} selected={false} traced={false} editMode={false} showLocks={showLocks} />
            </g>
          )
        })}
      </g>
      <EdgeLayer doc={doc} uid={uid} trace={null} selected={EMPTY} animateTrace={false} editMode={false} part="labels" />
      <OverlayLayer doc={doc} selected={EMPTY} guides={[]} connecting={null} zoom={1} editMode={false} />
    </>
  )
}

import { useMemo, useState } from 'react'
import {
  DIAGRAM_TYPES, DocsDiagramBlock, InsertDiagramMenu, MermaidLegacyBanner, TEMPLATE_LABEL, createTemplate, serializeDiagram,
  type DiagramDocument, type WorkspaceSnapshot,
} from '../lib/diagrams'
import { MOCK_WORKSPACE } from './mockWorkspace'

const LEGACY = `flowchart LR
  A([Inicio]) --> B{¿RFC válido?}
  B -->|Sí| C[Timbrar CFDI]
  B -. No .-> D[/Mostrar error/]
  C --> E([Fin])`

export function App() {
  const [dark, setDark] = useState(true)
  const [blocks, setBlocks] = useState<string[]>(() => DIAGRAM_TYPES.map((t) => serializeDiagram(createTemplate(t))))
  const [legacy, setLegacy] = useState<string | null>(LEGACY)
  const [ws, setWs] = useState<WorkspaceSnapshot>(MOCK_WORKSPACE)
  const toggle = () => {
    document.documentElement.classList.toggle('dark', !dark)
    setDark(!dark)
  }
  const insert = (doc: DiagramDocument) => setBlocks((b) => [serializeDiagram(doc), ...b])
  const lockToggle = () =>
    setWs((w) => ({ ...w, components: w.components.map((c) => (c.id === 'factura' ? { ...c, lock: c.lock ? null : { user: 'ana' } } : c)) }))
  const titles = useMemo(() => blocks.map((b) => { try { return JSON.parse(b).title as string } catch { return '?' } }), [blocks])
  return (
    <div className="pg">
      <header>
        <h1>@devtool/diagrams · playground</h1>
        <div className="row">
          <InsertDiagramMenu onInsert={insert} workspace={ws} />
          <button className="dt-btn" style={{ border: '1px solid var(--color-line)' }} onClick={lockToggle}>Alternar bloqueo @ana en factura</button>
          <button className="dt-btn" style={{ border: '1px solid var(--color-line)' }} onClick={toggle} data-testid="theme">{dark ? 'Modo claro' : 'Modo oscuro'}</button>
        </div>
      </header>
      {legacy && (
        <>
          <h2>Bloque Mermaid legado</h2>
          <MermaidLegacyBanner source={legacy} title="Flujo de timbrado" onConvert={(doc) => { insert(doc); setLegacy(null) }} />
          <pre style={{ fontSize: 11, color: 'var(--color-muted)' }}>{legacy}</pre>
        </>
      )}
      {blocks.map((src, i) => (
        <section key={i} data-testid={`block-${i}`}>
          <h2>{titles[i]}</h2>
          <DocsDiagramBlock
            source={src}
            workspace={ws}
            onSaveSource={(s) => setBlocks((b) => b.map((x, j) => (j === i ? s : x)))}
            onNavigate={(n) => alert(`Abrir ${n.ref?.componentId} en Código`)}
          />
        </section>
      ))}
      <p>{DIAGRAM_TYPES.map((t) => TEMPLATE_LABEL[t]).join(' · ')}</p>
    </div>
  )
}

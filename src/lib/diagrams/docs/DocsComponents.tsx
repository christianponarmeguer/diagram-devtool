/** Piezas para DocsView: bloque de diagrama, menú "Insertar diagrama" y banner de migración Mermaid. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRightLeft, ChevronDown, Plus, RefreshCw } from 'lucide-react'
import { DiagramEditor, type DiagramEditorProps } from '../editor/DiagramEditor'
import { LivePickerModal } from '../editor/LivePickerModal'
import { createTemplate, TEMPLATE_DESCRIPTION, TEMPLATE_LABEL } from '../templates'
import { DIAGRAM_TYPES, LIVE_TYPES, parseDiagramDocument, serializeDiagram, type DiagramDocument, type DiagramType } from '../types'
import { buildLiveDocument, type WorkspaceSnapshot } from '../live/syncWorkspace'
import { migrateMermaid } from '../live/mermaidMigrator'
import { v } from '../themes'

// ── Bloque ─────────────────────────────────────────────────────────────────
export interface DocsDiagramBlockProps extends Omit<DiagramEditorProps, 'doc' | 'onSave'> {
  /** JSON del bloque (DiagramOut.source o cuerpo del bloque cercado). */
  source: string
  /** Recibe el JSON serializado actualizado. */
  onSaveSource?: (source: string, doc: DiagramDocument) => void | Promise<void>
}

export function DocsDiagramBlock({ source, onSaveSource, ...rest }: DocsDiagramBlockProps) {
  const parsed = useMemo(() => {
    try {
      return { doc: parseDiagramDocument(source), error: null as string | null }
    } catch (e) {
      return { doc: null, error: (e as Error).message }
    }
  }, [source])
  if (!parsed.doc)
    return (
      <div className="dt-banner" role="alert" style={{ color: v('danger') }}>
        Diagrama inválido: {parsed.error}
      </div>
    )
  return <DiagramEditor {...rest} doc={parsed.doc} onSave={onSaveSource ? (d) => onSaveSource(serializeDiagram(d), d) : undefined} />
}

// ── Insertar diagrama ──────────────────────────────────────────────────────
export interface InsertDiagramMenuProps {
  onInsert: (doc: DiagramDocument) => void
  /** Habilita "Desde esquema actual (Vivo)". */
  workspace?: WorkspaceSnapshot
  /** Tipo por omisión para el modo vivo (er en proyectos SQL, deps en código). */
  liveType?: DiagramType
}

export function InsertDiagramMenu({ onInsert, workspace, liveType = 'er' }: InsertDiagramMenuProps) {
  const [open, setOpen] = useState(false)
  const [live, setLive] = useState<DiagramType | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button type="button" className="dt-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} style={{ border: `1px solid ${v('border')}`, background: v('card'), padding: '0 10px' }}>
        <Plus size={14} strokeWidth={1.5} />
        Insertar diagrama
        <ChevronDown size={13} strokeWidth={1.5} />
      </button>
      {open && (
        <div className="dt-popover" role="menu" style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, width: 300, padding: 4, zIndex: 20 }}>
          {DIAGRAM_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="menuitem"
              className="dt-btn"
              style={{ width: '100%', height: 'auto', padding: '7px 10px', justifyContent: 'flex-start', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}
              onClick={() => {
                setOpen(false)
                onInsert(createTemplate(t))
              }}
            >
              <span style={{ color: v('text'), fontWeight: 600 }}>{TEMPLATE_LABEL[t]}</span>
              <span style={{ fontWeight: 400, fontSize: 11 }}>{TEMPLATE_DESCRIPTION[t]}</span>
            </button>
          ))}
          {workspace && (
            <>
              <div style={{ height: 1, background: v('border'), margin: '4px 0' }} />
              {LIVE_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="menuitem"
                  className="dt-btn"
                  style={{ width: '100%', justifyContent: 'flex-start', padding: '0 10px', fontWeight: t === liveType ? 600 : 500 }}
                  onClick={() => {
                    setOpen(false)
                    setLive(t)
                  }}
                >
                  <RefreshCw size={13} strokeWidth={1.5} />
                  {`Desde esquema actual (Vivo) · ${TEMPLATE_LABEL[t]}`}
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {live && workspace && (
        <LivePickerModal
          type={live}
          snapshot={workspace}
          onClose={() => setLive(null)}
          onConfirm={(cfg) => {
            onInsert(buildLiveDocument(live, workspace, cfg))
            setLive(null)
          }}
        />
      )}
    </div>
  )
}

// ── Banner Mermaid legado ──────────────────────────────────────────────────
export interface MermaidLegacyBannerProps {
  source: string
  title?: string
  onConvert: (doc: DiagramDocument, warnings: string[]) => void
}

export function MermaidLegacyBanner({ source, title, onConvert }: MermaidLegacyBannerProps) {
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="dt-banner" role="status">
      <span style={{ flex: 1 }}>{error ? `No se pudo convertir: ${error}` : 'Diagrama Mermaid heredado. Conviértelo para editarlo directamente y exportarlo con el tema de DevTool.'}</span>
      <button
        type="button"
        className="dt-btn"
        style={{ border: `1px solid ${v('border')}`, background: v('card'), padding: '0 10px', color: v('text') }}
        onClick={() => {
          try {
            const r = migrateMermaid(source, title)
            if (title) r.doc.title = title
            onConvert(r.doc, r.warnings)
            setError(null)
          } catch (e) {
            setError((e as Error).message)
          }
        }}
      >
        <ArrowRightLeft size={13} strokeWidth={1.5} />
        Convertir a DevTool Diagram
      </button>
    </div>
  )
}

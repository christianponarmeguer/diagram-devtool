/**
 * Visor/editor completo de un diagrama: lienzo + barras + exportación + pantalla completa + modo vivo.
 * Es lo que DocsView monta por cada diagrama `dt-diagram`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { createDiagramStore, useDiagramStore, type DiagramStore } from '../store'
import { LIVE_TYPES, type DiagramDocument, type DiagramNode } from '../types'
import { layoutDiagram, needsLayout } from '../layout/elkLayout'
import { snap } from '../layout/geometry'
import { DiagramCanvas } from '../render/DiagramCanvas'
import { ReadToolbar, EditToolbar } from './DocsDiagramToolbar'
import { ExportPopover } from './ExportPopover'
import { LivePickerModal } from './LivePickerModal'
import * as A from './actions'
import { copyPng } from '../export/exportPng'
import { applyLiveSelection, syncLiveDocument, type WorkspaceSnapshot } from '../live/syncWorkspace'
import { v } from '../themes'

export interface DiagramEditorProps {
  doc: DiagramDocument
  /** Guardar (al pulsar Listo o Ctrl+S). Sin él, el diagrama es de solo lectura. */
  onSave?: (doc: DiagramDocument) => void | Promise<void>
  /** Snapshot del workspace para modo vivo (sincroniza al cambiar). */
  workspace?: WorkspaceSnapshot
  /** Ctrl+Clic en nodo con ref.componentId → abrir su código. */
  onNavigate?: (node: DiagramNode) => void
  showLocks?: boolean
  initialMode?: 'read' | 'edit'
  editHeight?: number
  /** Se llama con cada cambio (p. ej. autoguardado de borrador). */
  onChange?: (doc: DiagramDocument) => void
}

export function DiagramEditor({ doc, onSave, workspace, onNavigate, showLocks = true, initialMode = 'read', editHeight = 560, onChange }: DiagramEditorProps) {
  const [store] = useState<DiagramStore>(() => createDiagramStore(doc, onSave ? initialMode : 'read'))
  const mode = useDiagramStore(store, (s) => s.mode)
  const current = useDiagramStore(store, (s) => s.doc)
  const zoom = useDiagramStore(store, (s) => s.zoom)
  const selection = useDiagramStore(store, (s) => s.selection)
  const dirty = useDiagramStore(store, (s) => s.dirty)
  useDiagramStore(store, (s) => s.past.length + s.future.length)
  const [fullscreen, setFullscreen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hostRef = useRef<HTMLDivElement>(null)

  // Documento externo nuevo (y sin cambios locales) → reemplaza
  useEffect(() => {
    if (!store.getState().dirty && doc !== store.getState().doc) store.reset(doc)
  }, [doc, store])

  // Layout inicial si faltan posiciones
  useEffect(() => {
    if (!needsLayout(current)) return
    let alive = true
    layoutDiagram(current)
      .then((laid) => alive && store.reset(laid))
      .catch((e: Error) => setError(`Layout: ${e.message}`))
    return () => {
      alive = false
    }
  }, [current, store])

  // Modo vivo: sincronización no destructiva con el workspace
  useEffect(() => {
    if (!workspace || !store.getState().doc.live?.enabled) return
    const { doc: synced, report } = syncLiveDocument(store.getState().doc, workspace)
    if (report.added.length || report.stale.length || report.updated.length) store.reset(synced)
  }, [workspace, store])

  useEffect(() => {
    onChange?.(current)
  }, [current, onChange])

  const save = useCallback(async () => {
    if (!onSave) return
    setSaving(true)
    setError(null)
    try {
      await onSave(store.getState().doc)
      store.markSaved()
    } catch (e) {
      setError((e as Error).message)
      throw e
    } finally {
      setSaving(false)
    }
  }, [onSave, store])

  const done = async () => {
    try {
      if (store.getState().dirty) await save()
      store.setState({ mode: 'read', selection: [], editing: null })
    } catch {
      /* se queda en edición mostrando el error */
    }
  }

  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !store.getState().editing && !store.getState().search.open) setFullscreen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen, store])

  const onKeyDownCapture = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && mode === 'edit') {
      e.preventDefault()
      void save().catch(() => undefined)
    }
  }

  const element = () => hostRef.current?.querySelector('.dt-diagram') ?? hostRef.current
  const copy = async () => {
    try {
      await copyPng(store.getState().doc, { theme: 'current', scale: 2, element: element() ?? undefined })
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const viewCenter = () => {
    const s = store.getState()
    const el = element() as HTMLElement | null
    const w = el?.clientWidth ?? 600
    const h = el?.clientHeight ?? 400
    return { x: snap((w / 2 - s.pan.x) / s.zoom - 64), y: snap((h / 2 - s.pan.y) / s.zoom - 24) }
  }

  const firstNode = selection.find((x) => x.kind === 'node')?.id
  const canAddRow = current.type === 'sequence' ? current.sequence!.participants.length > 0 : !!firstNode
  const canLive = !!workspace && LIVE_TYPES.includes(current.type)

  const editToolbar = (
    <EditToolbar
      type={current.type}
      zoom={zoom}
      canUndo={store.canUndo()}
      canRedo={store.canRedo()}
      canAddRow={canAddRow}
      canLive={canLive}
      saving={saving}
      fullscreen={fullscreen}
      onDone={done}
      onUndo={() => store.undo()}
      onRedo={() => store.redo()}
      onAddNode={() => {
        if (current.type === 'sequence') {
          const r = A.addParticipant(store.getState().doc)
          store.commit(r.doc)
          store.setState({ selection: [{ kind: 'node', id: r.id }], editing: { kind: 'participant', id: r.id } })
          return
        }
        const p = viewCenter()
        const r = A.addNodeAt(store.getState().doc, p.x, p.y)
        store.commit(r.doc)
        store.setState({ selection: [{ kind: 'node', id: r.id }], editing: { kind: 'node', id: r.id } })
      }}
      onAddRow={() => {
        if (current.type === 'sequence') {
          const r = A.addMessage(store.getState().doc, firstNode)
          if (r) (store.commit(r.doc), store.setState({ selection: [{ kind: 'edge', id: r.id }], editing: { kind: 'message', id: r.id } }))
          return
        }
        if (firstNode) store.commit((d) => A.addRow(d, firstNode))
      }}
      onAddNote={() => {
        const r = A.addNote(store.getState().doc, firstNode)
        store.commit(r.doc)
        store.setState({ selection: [{ kind: 'note', id: r.id }], editing: { kind: 'note', id: r.id } })
      }}
      onAddGroup={() => {
        const ids = selection.filter((x) => x.kind === 'node').map((x) => x.id)
        const r = A.addGroup(store.getState().doc, ids)
        store.commit(r.doc)
        store.setState({ selection: [{ kind: 'group', id: r.id }], editing: { kind: 'group', id: r.id } })
      }}
      onAutoLayout={() => {
        layoutDiagram(store.getState().doc, { force: true })
          .then((laid) => {
            store.commit(laid)
            requestAnimationFrame(() => store.viewport?.fit())
          })
          .catch((e: Error) => setError(`Layout: ${e.message}`))
      }}
      onLive={() => setPickerOpen(true)}
      onZoomIn={() => store.viewport?.zoomBy(1.2)}
      onZoomOut={() => store.viewport?.zoomBy(1 / 1.2)}
      onFit={() => store.viewport?.fit()}
      onExport={() => setExportOpen((o) => !o)}
      onFullscreen={() => setFullscreen((f) => !f)}
    />
  )

  const chrome = (
    <>
      {mode === 'edit' ? (
        editToolbar
      ) : (
        <ReadToolbar
          canEdit={!!onSave}
          copied={copied}
          fullscreen={fullscreen}
          onEdit={() => {
            store.setState({ mode: 'edit' })
            requestAnimationFrame(() => store.viewport?.fit())
          }}
          onCopyPng={copy}
          onExport={() => setExportOpen((o) => !o)}
          onFullscreen={() => setFullscreen((f) => !f)}
        />
      )}
      {exportOpen && <ExportPopover doc={current} element={element()} onClose={() => setExportOpen(false)} style={{ position: 'absolute', top: 48, right: 8, zIndex: 7 }} />}
      {error && (
        <div className="dt-banner" role="alert" style={{ position: 'absolute', left: 8, bottom: 8, zIndex: 6, color: v('danger') }}>
          {error}
          <button type="button" className="dt-btn" onClick={() => setError(null)} aria-label="Cerrar aviso">
            ×
          </button>
        </div>
      )}
      {mode === 'edit' && dirty && !saving && (
        <span className="dt-mono" style={{ position: 'absolute', left: 10, bottom: 8, fontSize: 10.5, color: v('muted'), zIndex: 3 }}>
          sin guardar
        </span>
      )}
    </>
  )

  const canvas = (fs: boolean) => (
    <div style={{ position: 'relative', height: fs ? '100%' : undefined, display: fs ? 'flex' : undefined, flexDirection: 'column' }}>
      <DiagramCanvas store={store} fullscreen={fs} showLocks={showLocks} editHeight={editHeight} onNavigate={onNavigate} />
      {chrome}
    </div>
  )

  const empty = current.type === 'sequence' ? !current.sequence?.participants.length : !current.nodes.length && !current.notes.length

  return (
    <div ref={hostRef} className="dt-diagram-host" onKeyDownCapture={onKeyDownCapture} style={{ position: 'relative' }}>
      {fullscreen ? (
        <>
          <div style={{ height: 120, border: `1px dashed ${v('border')}`, borderRadius: 10, display: 'grid', placeItems: 'center', color: v('muted'), fontSize: 12 }}>
            Diagrama en pantalla completa · Esc para volver
          </div>
          {createPortal(
            <div className="dt-fullscreen" role="dialog" aria-modal="true" aria-label={`${current.title} · pantalla completa`} onKeyDownCapture={onKeyDownCapture}>
              {canvas(true)}
            </div>,
            document.body,
          )}
        </>
      ) : (
        canvas(false)
      )}
      {empty && mode === 'read' && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: v('muted'), fontSize: 12, pointerEvents: 'none' }}>Diagrama vacío · Editar para agregar elementos</div>
      )}
      {pickerOpen && workspace && (
        <LivePickerModal
          type={current.type}
          snapshot={workspace}
          initial={current.live}
          onClose={() => setPickerOpen(false)}
          onConfirm={(cfg) => {
            setPickerOpen(false)
            const next = applyLiveSelection(store.getState().doc, workspace, cfg)
            layoutDiagram(next)
              .then((laid) => store.commit(laid))
              .catch((e: Error) => setError(`Layout: ${e.message}`))
          }}
        />
      )}
    </div>
  )
}

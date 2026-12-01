/**
 * Barra flotante: en lectura solo 4 íconos (Editar, Copiar PNG, Exportar, Pantalla completa);
 * en edición, la barra completa.
 */
import { Check, Copy, Download, Maximize2, Minimize2, Pencil, Plus, Redo2, RefreshCw, Rows3, Scan, SquareDashed, StickyNote, Undo2, WandSparkles, ZoomIn, ZoomOut, MessageSquarePlus, UserPlus } from 'lucide-react'
import type { DiagramType } from '../types'

const I = { size: 15, strokeWidth: 1.5 }

export interface ReadToolbarProps {
  canEdit: boolean
  copied: boolean
  fullscreen: boolean
  onEdit: () => void
  onCopyPng: () => void
  onExport: () => void
  onFullscreen: () => void
}

export function ReadToolbar({ canEdit, copied, fullscreen, onEdit, onCopyPng, onExport, onFullscreen }: ReadToolbarProps) {
  return (
    <div className="dt-toolbar dt-read-toolbar" role="toolbar" aria-label="Acciones del diagrama" style={{ position: 'absolute', top: 8, right: 8, zIndex: 5 }}>
      {canEdit && (
        <button type="button" className="dt-btn" title="Editar" aria-label="Editar" onClick={onEdit}>
          <Pencil {...I} />
        </button>
      )}
      <button type="button" className="dt-btn" title={copied ? 'Copiado' : 'Copiar PNG'} aria-label="Copiar PNG" onClick={onCopyPng}>
        {copied ? <Check {...I} /> : <Copy {...I} />}
      </button>
      <button type="button" className="dt-btn" title="Exportar" aria-label="Exportar" onClick={onExport}>
        <Download {...I} />
      </button>
      <button type="button" className="dt-btn" title={fullscreen ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'} aria-label="Pantalla completa" onClick={onFullscreen}>
        {fullscreen ? <Minimize2 {...I} /> : <Maximize2 {...I} />}
      </button>
    </div>
  )
}

export interface EditToolbarProps {
  type: DiagramType
  zoom: number
  canUndo: boolean
  canRedo: boolean
  canAddRow: boolean
  canLive: boolean
  saving: boolean
  fullscreen: boolean
  onDone: () => void
  onUndo: () => void
  onRedo: () => void
  onAddNode: () => void
  onAddRow: () => void
  onAddNote: () => void
  onAddGroup: () => void
  onAutoLayout: () => void
  onLive: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: () => void
  onExport: () => void
  onFullscreen: () => void
}

export function EditToolbar(p: EditToolbarProps) {
  const seq = p.type === 'sequence'
  return (
    <div className="dt-toolbar" role="toolbar" aria-label="Edición del diagrama" style={{ position: 'absolute', top: 8, right: 8, zIndex: 5, flexWrap: 'wrap', maxWidth: 'calc(100% - 16px)' }} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className="dt-btn" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" disabled={!p.canUndo} onClick={p.onUndo}>
        <Undo2 {...I} />
      </button>
      <button type="button" className="dt-btn" title="Rehacer (Ctrl+Shift+Z)" aria-label="Rehacer" disabled={!p.canRedo} onClick={p.onRedo}>
        <Redo2 {...I} />
      </button>
      <span className="dt-sep" />
      {seq ? (
        <>
          <button type="button" className="dt-btn" title="Agregar participante" aria-label="Agregar participante" onClick={p.onAddNode}>
            <UserPlus {...I} />
          </button>
          <button type="button" className="dt-btn" title="Agregar mensaje (Tab)" aria-label="Agregar mensaje" onClick={p.onAddRow}>
            <MessageSquarePlus {...I} />
          </button>
        </>
      ) : (
        <>
          <button type="button" className="dt-btn" title="Agregar nodo" aria-label="Agregar nodo" onClick={p.onAddNode}>
            <Plus {...I} />
          </button>
          {(p.type === 'er' || p.type === 'class' || p.type === 'lineage') && (
            <button type="button" className="dt-btn" title={p.type === 'class' ? 'Agregar miembro' : 'Agregar columna'} aria-label="Agregar fila" disabled={!p.canAddRow} onClick={p.onAddRow}>
              <Rows3 {...I} />
            </button>
          )}
        </>
      )}
      <button type="button" className="dt-btn" title="Nota técnica" aria-label="Agregar nota" onClick={p.onAddNote}>
        <StickyNote {...I} />
      </button>
      {!seq && (
        <button type="button" className="dt-btn" title="Agrupar selección" aria-label="Agrupar" onClick={p.onAddGroup}>
          <SquareDashed {...I} />
        </button>
      )}
      {!seq && (
        <button type="button" className="dt-btn" title="Auto-ordenar (limpia posiciones fijadas)" aria-label="Auto-ordenar" onClick={p.onAutoLayout}>
          <WandSparkles {...I} />
        </button>
      )}
      {p.canLive && (
        <button type="button" className="dt-btn" title="Subconjunto en vivo" aria-label="Subconjunto en vivo" onClick={p.onLive}>
          <RefreshCw {...I} />
        </button>
      )}
      <span className="dt-sep" />
      <button type="button" className="dt-btn" title="Alejar" aria-label="Alejar" onClick={p.onZoomOut}>
        <ZoomOut {...I} />
      </button>
      <button type="button" className="dt-btn dt-mono" title="Ajustar a la vista" aria-label="Ajustar a la vista" onClick={p.onFit} style={{ minWidth: 44, fontSize: 11 }}>
        {Math.round(p.zoom * 100)}%
      </button>
      <button type="button" className="dt-btn" title="Acercar" aria-label="Acercar" onClick={p.onZoomIn}>
        <ZoomIn {...I} />
      </button>
      <button type="button" className="dt-btn" title="Encuadrar" aria-label="Encuadrar" onClick={p.onFit}>
        <Scan {...I} />
      </button>
      <span className="dt-sep" />
      <button type="button" className="dt-btn" title="Exportar" aria-label="Exportar" onClick={p.onExport}>
        <Download {...I} />
      </button>
      <button type="button" className="dt-btn" title="Pantalla completa" aria-label="Pantalla completa" onClick={p.onFullscreen}>
        {p.fullscreen ? <Minimize2 {...I} /> : <Maximize2 {...I} />}
      </button>
      <button type="button" className="dt-btn dt-btn-primary" title="Guardar y salir de edición" onClick={p.onDone} disabled={p.saving} style={{ marginLeft: 4 }}>
        <Check {...I} />
        {p.saving ? 'Guardando…' : 'Listo'}
      </button>
    </div>
  )
}

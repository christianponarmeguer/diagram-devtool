/**
 * Estado aislado por instancia de diagrama (sin dependencias externas).
 * Selección, hover/path tracing, zoom/pan, modo, edición de texto y pila Undo/Redo.
 */
import { useSyncExternalStore } from 'react'
import type { DiagramDocument } from './types'

export type DiagramMode = 'read' | 'edit'

export type SelectionItem =
  | { kind: 'node'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'group'; id: string }
  | { kind: 'note'; id: string }

export interface TextEditTarget {
  kind: 'node' | 'row' | 'edge' | 'group' | 'note' | 'participant' | 'message'
  id: string
  rowId?: string
  /** Campo de la fila: nombre o tipo */
  field?: 'name' | 'type'
}

export interface Guide {
  axis: 'x' | 'y'
  pos: number
  from: number
  to: number
  /** Distancia en px a mostrar (Smart Guides) */
  distance?: { value: number; at: number }
}

export interface DiagramState {
  doc: DiagramDocument
  mode: DiagramMode
  selection: SelectionItem[]
  hover: SelectionItem | null
  zoom: number
  pan: { x: number; y: number }
  editing: TextEditTarget | null
  guides: Guide[]
  search: { open: boolean; query: string; index: number }
  past: DiagramDocument[]
  future: DiagramDocument[]
  /** Hay cambios sin guardar respecto al último `markSaved`. */
  dirty: boolean
}

const HISTORY_LIMIT = 100

export interface DiagramStore {
  getState(): DiagramState
  setState(patch: Partial<DiagramState> | ((s: DiagramState) => Partial<DiagramState>)): void
  subscribe(fn: () => void): () => void
  /** Cambia el documento registrando historial. */
  commit(next: DiagramDocument | ((d: DiagramDocument) => DiagramDocument)): void
  /** Cambia el documento sin historial (arrastre en curso). */
  preview(next: DiagramDocument): void
  /** Inicia una transacción: el próximo `endTransaction` registra un solo paso. */
  beginTransaction(): void
  endTransaction(): void
  undo(): void
  redo(): void
  canUndo(): boolean
  canRedo(): boolean
  select(items: SelectionItem[]): void
  markSaved(): void
  /** Reemplaza el documento desde fuera (p. ej. sincronización) sin historial. */
  reset(doc: DiagramDocument): void
  /** Control de vista registrado por el lienzo montado (zoom/encuadre). */
  viewport: ViewportController | null
}

export interface ViewportController {
  fit(): void
  zoomBy(factor: number): void
  centerOn(x: number, y: number): void
  getSvg(): SVGSVGElement | null
}

export function createDiagramStore(doc: DiagramDocument, mode: DiagramMode = 'read'): DiagramStore {
  let state: DiagramState = {
    doc,
    mode,
    selection: [],
    hover: null,
    zoom: 1,
    pan: { x: 0, y: 0 },
    editing: null,
    guides: [],
    search: { open: false, query: '', index: 0 },
    past: [],
    future: [],
    dirty: false,
  }
  const listeners = new Set<() => void>()
  let txBase: DiagramDocument | null = null
  const emit = () => listeners.forEach((l) => l())

  const store: DiagramStore = {
    viewport: null,
    getState: () => state,
    setState(patch) {
      const p = typeof patch === 'function' ? patch(state) : patch
      state = { ...state, ...p }
      emit()
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    commit(next) {
      const nd = typeof next === 'function' ? next(state.doc) : next
      if (nd === state.doc) return
      const base = txBase ?? state.doc
      if (txBase) {
        state = { ...state, doc: nd, dirty: true }
      } else {
        state = { ...state, doc: nd, past: [...state.past, base].slice(-HISTORY_LIMIT), future: [], dirty: true }
      }
      emit()
    },
    preview(next) {
      state = { ...state, doc: next }
      emit()
    },
    beginTransaction() {
      txBase = state.doc
    },
    endTransaction() {
      const base = txBase
      txBase = null
      if (base && base !== state.doc) {
        state = { ...state, past: [...state.past, base].slice(-HISTORY_LIMIT), future: [], dirty: true }
        emit()
      }
    },
    undo() {
      const prev = state.past[state.past.length - 1]
      if (!prev) return
      state = { ...state, doc: prev, past: state.past.slice(0, -1), future: [state.doc, ...state.future], selection: [], dirty: true }
      emit()
    },
    redo() {
      const next = state.future[0]
      if (!next) return
      state = { ...state, doc: next, past: [...state.past, state.doc], future: state.future.slice(1), selection: [], dirty: true }
      emit()
    },
    canUndo: () => state.past.length > 0,
    canRedo: () => state.future.length > 0,
    select(items) {
      state = { ...state, selection: items }
      emit()
    },
    markSaved() {
      state = { ...state, dirty: false }
      emit()
    },
    reset(d) {
      state = { ...state, doc: d }
      emit()
    },
  }
  return store
}

export function useDiagramStore<T>(store: DiagramStore, selector: (s: DiagramState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()), () => selector(store.getState()))
}

export const isSelected = (s: DiagramState, kind: SelectionItem['kind'], id: string): boolean =>
  s.selection.some((x) => x.kind === kind && x.id === id)

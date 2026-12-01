/**
 * <svg> raíz: cuadrícula de puntos, <defs> de marcadores y capas ordenadas
 * grid → groups → edges → nodes → overlays. Pan/zoom nativo sin secuestrar el scroll en lectura.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Map as MapIcon, ChevronDown, Search, X } from 'lucide-react'
import { v } from '../themes'
import { HEADER_H, STRIPE_H, contentBounds, nodeBox, rowCenterY, snap, usesRows, type Box } from '../layout/geometry'
import { layoutSequence } from '../layout/sequenceLayout'
import { useDiagramStore, type DiagramStore, type SelectionItem, type TextEditTarget } from '../store'
import { resolveEdgeStyle, type DiagramDocument, type DiagramNode, type Point } from '../types'
import * as A from '../editor/actions'
import { EdgeContextBar } from '../editor/EdgeContextBar'
import { InlineTextEditor } from '../editor/InlineTextEditor'
import { EdgeLayer, MarkerDefs, findRoute } from './EdgeLayer'
import { GroupLayer } from './GroupLayer'
import { OverlayLayer, computeGuides, noteBox } from './OverlayLayer'
import { labelPosition } from './paths'
import { traceFrom } from './tracing'
import { SequenceView } from './nodes/SequenceView'
import { NodeView } from './StaticDiagram'

const PAD = 24
const READ_MAX_H = 720
const MIN_Z = 0.2
const MAX_Z = 3

export interface DiagramCanvasProps {
  store: DiagramStore
  fullscreen?: boolean
  showLocks?: boolean
  /** Alto del lienzo en modo edición (px). */
  editHeight?: number
  /** Ctrl+Clic en un nodo con ref.componentId. */
  onNavigate?: (node: DiagramNode) => void
}

type Drag =
  | { kind: 'pan'; sx: number; sy: number; px: number; py: number; moved: boolean }
  | { kind: 'nodes'; sx: number; sy: number; primary: string; starts: Map<string, Point>; base: DiagramDocument; moved: boolean }
  | { kind: 'group'; sx: number; sy: number; id: string; base: DiagramDocument; moved: boolean }
  | { kind: 'note'; sx: number; sy: number; id: string; start: Point; base: DiagramDocument; moved: boolean }
  | { kind: 'connect'; node: string; row?: string; from: Point; to: Point }

export function DiagramCanvas({ store, fullscreen = false, showLocks = true, editHeight = 560, onNavigate }: DiagramCanvasProps) {
  const uid = 'dt' + useId().replace(/[^\w]/g, '')
  const doc = useDiagramStore(store, (s) => s.doc)
  const mode = useDiagramStore(store, (s) => s.mode)
  const selection = useDiagramStore(store, (s) => s.selection)
  const hover = useDiagramStore(store, (s) => s.hover)
  const zoom = useDiagramStore(store, (s) => s.zoom)
  const pan = useDiagramStore(store, (s) => s.pan)
  const editing = useDiagramStore(store, (s) => s.editing)
  const guides = useDiagramStore(store, (s) => s.guides)
  const search = useDiagramStore(store, (s) => s.search)

  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 800, h: 400 })
  const [connecting, setConnecting] = useState<{ from: Point; to: Point } | null>(null)
  const [miniOpen, setMiniOpen] = useState(true)
  const drag = useRef<Drag | null>(null)
  const userView = useRef(false)

  const edit = mode === 'edit'
  const interactive = edit || fullscreen
  const isSeq = doc.type === 'sequence'
  const seqLayout = useMemo(() => (isSeq && doc.sequence ? layoutSequence(doc.sequence) : null), [isSeq, doc.sequence])
  const bounds: Box = useMemo(() => (seqLayout ? { x: 0, y: 0, width: seqLayout.width, height: seqLayout.height } : contentBounds(doc)), [seqLayout, doc])

  // ── Tamaño y encuadre ─────────────────────────────────────────────────────
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const readZoom = Math.min(1, (size.w - 2 * PAD) / Math.max(1, bounds.width), (READ_MAX_H - 2 * PAD) / Math.max(1, bounds.height))
  const height = fullscreen ? undefined : edit ? editHeight : Math.ceil(Math.max(120, bounds.height * (userView.current ? zoom : readZoom) + 2 * PAD))

  const fit = useCallback(() => {
    const el = containerRef.current
    const w = el?.clientWidth ?? size.w
    const h = interactive ? (el?.clientHeight ?? size.h) : READ_MAX_H
    const z = Math.max(MIN_Z, Math.min(1, (w - 2 * PAD) / Math.max(1, bounds.width), (h - 2 * PAD) / Math.max(1, bounds.height)))
    const hh = interactive ? h : bounds.height * z + 2 * PAD
    userView.current = false
    store.setState({ zoom: z, pan: { x: (w - bounds.width * z) / 2 - bounds.x * z, y: (hh - bounds.height * z) / 2 - bounds.y * z } })
  }, [bounds, interactive, size.w, size.h, store])

  // Lectura: encuadre automático mientras el usuario no haga zoom/pan
  useEffect(() => {
    if (!userView.current) fit()
  }, [fit, size.w, size.h, bounds.width, bounds.height, interactive])

  const zoomAt = useCallback(
    (factor: number, sx: number, sy: number) => {
      const s = store.getState()
      const z = Math.max(MIN_Z, Math.min(MAX_Z, s.zoom * factor))
      const wx = (sx - s.pan.x) / s.zoom
      const wy = (sy - s.pan.y) / s.zoom
      userView.current = true
      store.setState({ zoom: z, pan: { x: sx - wx * z, y: sy - wy * z } })
    },
    [store],
  )

  const centerOn = useCallback(
    (x: number, y: number) => {
      const s = store.getState()
      const el = containerRef.current
      if (!el) return
      userView.current = true
      store.setState({ pan: { x: el.clientWidth / 2 - x * s.zoom, y: el.clientHeight / 2 - y * s.zoom } })
    },
    [store],
  )

  useEffect(() => {
    store.viewport = {
      fit,
      zoomBy: (f) => zoomAt(f, (containerRef.current?.clientWidth ?? 0) / 2, (containerRef.current?.clientHeight ?? 0) / 2),
      centerOn,
      getSvg: () => svgRef.current,
    }
    return () => {
      store.viewport = null
    }
  }, [store, fit, zoomAt, centerOn])

  // Rueda: lectura → scroll normal salvo Ctrl+Rueda; edición/pantalla completa → pan, Ctrl+Rueda zoom
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
      } else if (interactive) {
        e.preventDefault()
        const s = store.getState()
        userView.current = true
        store.setState({ pan: { x: s.pan.x - e.deltaX, y: s.pan.y - e.deltaY } })
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [interactive, store, zoomAt])

  // ── Utilidades ────────────────────────────────────────────────────────────
  const toWorld = (cx: number, cy: number): Point => {
    const r = svgRef.current!.getBoundingClientRect()
    const s = store.getState()
    return { x: (cx - r.left - s.pan.x) / s.zoom, y: (cy - r.top - s.pan.y) / s.zoom }
  }
  const select = (items: SelectionItem[]) => store.setState({ selection: items, editing: null })
  const selIds = useMemo(() => new Set(selection.map((s) => s.id)), [selection])

  // ── Path tracing ──────────────────────────────────────────────────────────
  const traceItem = selection.length === 1 && (selection[0].kind === 'node' || selection[0].kind === 'edge') ? selection[0] : hover
  const trace = useMemo(() => (isSeq ? null : traceFrom(doc, traceItem)), [doc, traceItem, isSeq])
  const seqTrace = useMemo(() => {
    if (!isSeq || !traceItem || !doc.sequence) return null
    const ids = new Set<string>([traceItem.id])
    for (const m of doc.sequence.messages) {
      if (m.id === traceItem.id) {
        ids.add(m.from)
        ids.add(m.to)
      }
      if (m.from === traceItem.id || m.to === traceItem.id) ids.add(m.id)
    }
    return ids
  }, [isSeq, traceItem, doc.sequence])

  // ── Arrastres ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = drag.current
      if (!d) return
      const s = store.getState()
      if (d.kind === 'pan') {
        const dx = e.clientX - d.sx
        const dy = e.clientY - d.sy
        if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true
        if (d.moved) {
          userView.current = true
          store.setState({ pan: { x: d.px + dx, y: d.py + dy } })
        }
        return
      }
      if (d.kind === 'connect') {
        d.to = toWorld(e.clientX, e.clientY)
        setConnecting({ from: d.from, to: d.to })
        return
      }
      const dx = (e.clientX - d.sx) / s.zoom
      const dy = (e.clientY - d.sy) / s.zoom
      if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3 / s.zoom) return
      d.moved = true
      if (d.kind === 'nodes') {
        const prim = d.base.nodes.find((n) => n.id === d.primary)!
        const st = d.starts.get(d.primary)!
        const pb = nodeBox(prim, d.base.type)
        const moving = { ...pb, x: snap(st.x + dx), y: snap(st.y + dy) }
        const others = d.base.nodes.filter((n) => !d.starts.has(n.id)).map((n) => nodeBox(n, d.base.type))
        const g = e.altKey ? { dx: 0, dy: 0, guides: [] } : computeGuides(moving, others, 6 / s.zoom)
        const offX = moving.x + g.dx - st.x
        const offY = moving.y + g.dy - st.y
        const pos = new Map<string, Point>()
        d.starts.forEach((p, id) => pos.set(id, { x: Math.round(p.x + offX), y: Math.round(p.y + offY) }))
        store.preview(A.moveNodes(d.base, pos))
        store.setState({ guides: g.guides })
      } else if (d.kind === 'group') {
        const ox = snap(dx)
        const oy = snap(dy)
        const next = structuredClone(d.base)
        const ids = new Set<string>([d.id])
        let grew = true
        while (grew) {
          grew = false
          for (const g of next.groups) if (g.parentId && ids.has(g.parentId) && !ids.has(g.id)) (ids.add(g.id), (grew = true))
        }
        for (const g of next.groups) if (ids.has(g.id)) (g.x = (g.x ?? 0) + ox, g.y = (g.y ?? 0) + oy, (g.pinned = true))
        for (const n of next.nodes) if (n.groupId && ids.has(n.groupId)) (n.x = (n.x ?? 0) + ox, n.y = (n.y ?? 0) + oy, (n.pinned = true))
        store.preview(next)
      } else if (d.kind === 'note') {
        const next = structuredClone(d.base)
        const n = next.notes.find((x) => x.id === d.id)!
        n.x = snap(d.start.x + dx)
        n.y = snap(d.start.y + dy)
        store.preview(next)
      }
    }
    const onUp = (e: PointerEvent) => {
      const d = drag.current
      drag.current = null
      if (!d) return
      if (d.kind === 'connect') {
        setConnecting(null)
        const el = document.elementFromPoint(e.clientX, e.clientY)
        const port = el?.closest('[data-port-node]') as SVGElement | null
        const nodeEl = el?.closest('[data-node-id]') as SVGElement | null
        const target = port?.dataset.portNode ?? nodeEl?.dataset.nodeId
        if (target && (target !== d.node || d.row)) {
          store.commit((doc) => A.connect(doc, d.node, target, d.row, port?.dataset.portRow))
        }
        return
      }
      if (d.kind === 'pan') return
      store.setState({ guides: [] })
      store.endTransaction()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store])

  const onBackgroundDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    containerRef.current?.focus({ preventScroll: true })
    select([])
    const s = store.getState()
    drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, px: s.pan.x, py: s.pan.y, moved: false }
  }

  const onNodeDown = (e: React.PointerEvent, node: DiagramNode) => {
    if (e.button !== 0) return
    e.stopPropagation()
    containerRef.current?.focus({ preventScroll: true })
    if ((e.ctrlKey || e.metaKey) && node.ref?.componentId && onNavigate) {
      onNavigate(node)
      return
    }
    const portEl = (e.target as Element).closest('[data-port-node]') as SVGElement | null
    if (portEl && edit) {
      const row = portEl.dataset.portRow
      const from = { x: (node.x ?? 0) + Number(portEl.getAttribute('cx')), y: (node.y ?? 0) + Number(portEl.getAttribute('cy')) }
      drag.current = { kind: 'connect', node: node.id, row, from, to: from }
      return
    }
    const s = store.getState()
    let sel = s.selection
    if (e.shiftKey) {
      sel = sel.some((x) => x.id === node.id) ? sel.filter((x) => x.id !== node.id) : [...sel, { kind: 'node', id: node.id }]
    } else if (!sel.some((x) => x.kind === 'node' && x.id === node.id)) sel = [{ kind: 'node', id: node.id }]
    select(sel)
    if (!edit) return
    const starts = new Map<string, Point>()
    for (const it of sel) {
      if (it.kind !== 'node') continue
      const n = s.doc.nodes.find((x) => x.id === it.id)
      if (n) starts.set(n.id, { x: n.x ?? 0, y: n.y ?? 0 })
    }
    if (!starts.has(node.id)) return
    store.beginTransaction()
    drag.current = { kind: 'nodes', sx: e.clientX, sy: e.clientY, primary: node.id, starts, base: s.doc, moved: false }
  }

  const onNodeDouble = (e: React.MouseEvent, node: DiagramNode) => {
    if (!edit) return
    e.stopPropagation()
    const rowEl = (e.target as Element).closest('[data-row-id]') as SVGElement | null
    if (rowEl && usesRows(doc.type)) store.setState({ editing: { kind: 'row', id: node.id, rowId: rowEl.dataset.rowId } })
    else if (node.shape !== 'initial' && node.shape !== 'final') store.setState({ editing: { kind: 'node', id: node.id } })
  }

  // ── Teclado ───────────────────────────────────────────────────────────────
  const startEditSelected = () => {
    const it = store.getState().selection[0]
    if (!it) return
    const map: Record<SelectionItem['kind'], TextEditTarget['kind']> = { node: isSeq ? 'participant' : 'node', edge: isSeq ? 'message' : 'edge', group: 'group', note: 'note' }
    store.setState({ editing: { kind: map[it.kind], id: it.id } })
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const s = store.getState()
    if (s.editing) return
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'f') {
      e.preventDefault()
      store.setState({ search: { open: true, query: s.search.query, index: 0 } })
      return
    }
    if (e.key === 'Escape') {
      if (s.search.open) store.setState({ search: { ...s.search, open: false } })
      else if (s.selection.length) select([])
      return
    }
    if (!edit) return
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) store.redo()
      else store.undo()
      return
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault()
      store.redo()
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!s.selection.length) return
      e.preventDefault()
      store.commit((d) => A.deleteSelection(d, s.selection))
      select([])
      return
    }
    if (e.key === 'F2') {
      e.preventDefault()
      startEditSelected()
      return
    }
    const one = s.selection.length === 1 && s.selection[0].kind === 'node' ? s.selection[0].id : null
    if (e.key === 'Tab' && one) {
      e.preventDefault()
      if (isSeq) {
        const r = A.addMessage(s.doc, one)
        if (r) (store.commit(r.doc), select([{ kind: 'edge', id: r.id }]))
        return
      }
      const r = A.addChild(s.doc, one)
      if (r) {
        store.commit(r.doc)
        store.setState({ selection: [{ kind: 'node', id: r.id }], editing: { kind: 'node', id: r.id } })
      }
      return
    }
    if (e.key === 'Enter' && one && !isSeq) {
      e.preventDefault()
      const r = A.addSibling(s.doc, one)
      if (r) {
        store.commit(r.doc)
        store.setState({ selection: [{ kind: 'node', id: r.id }], editing: { kind: 'node', id: r.id } })
      }
      return
    }
    if (e.key.startsWith('Arrow') && s.selection.some((x) => x.kind === 'node') && !isSeq) {
      e.preventDefault()
      const step = e.shiftKey ? 1 : 8
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      const pos = new Map<string, Point>()
      for (const it of s.selection) {
        const n = s.doc.nodes.find((x) => x.id === it.id)
        if (n) pos.set(n.id, { x: (n.x ?? 0) + dx, y: (n.y ?? 0) + dy })
      }
      store.commit((d) => A.moveNodes(d, pos))
    }
  }

  // ── Edición inline: caja y valor ──────────────────────────────────────────
  const editBox = useMemo((): { box: Box; value: string; mono?: boolean; multiline?: boolean } | null => {
    if (!editing) return null
    if (editing.kind === 'node' || editing.kind === 'row') {
      const n = doc.nodes.find((x) => x.id === editing.id)
      if (!n) return null
      const b = nodeBox(n, doc.type)
      if (editing.kind === 'row') {
        const r = n.rows?.find((x) => x.id === editing.rowId)
        const cy = rowCenterY(n, editing.rowId!, doc.type)
        if (!r || cy == null) return null
        return { box: { x: b.x + 4, y: b.y + cy - 12, width: b.width - 8, height: 24 }, value: r.type ? `${r.name} ${r.type}` : r.name, mono: true }
      }
      if (usesRows(doc.type)) return { box: { x: b.x + 28, y: b.y + STRIPE_H + 4, width: b.width - 36, height: HEADER_H - 8 }, value: n.label, mono: true }
      return { box: { x: b.x + 4, y: b.y + b.height / 2 - 14, width: b.width - 8, height: 28 }, value: n.label }
    }
    if (editing.kind === 'edge') {
      const e = doc.edges.find((x) => x.id === editing.id)
      if (!e) return null
      const r = findRoute(doc, e.id)
      if (!r) return null
      const p = labelPosition(r, 'center', 0)
      return { box: { x: p.x - 80, y: p.y - 13, width: 160, height: 26 }, value: e.label ?? '', mono: true }
    }
    if (editing.kind === 'group') {
      const g = doc.groups.find((x) => x.id === editing.id)
      if (!g) return null
      return { box: { x: g.x ?? 0, y: g.y ?? 0, width: 200, height: 26 }, value: g.label }
    }
    if (editing.kind === 'note') {
      const n = doc.notes.find((x) => x.id === editing.id)
      if (!n) return null
      return { box: noteBox(n), value: n.text, multiline: true }
    }
    if (seqLayout && editing.kind === 'participant') {
      const p = seqLayout.participants.find((x) => x.id === editing.id)
      return p ? { box: { x: p.x, y: p.y + 6, width: p.width, height: p.height - 12 }, value: p.label } : null
    }
    if (seqLayout && editing.kind === 'message') {
      const m = seqLayout.messages.find((x) => x.id === editing.id)
      return m ? { box: { x: m.self ? m.labelX : m.labelX - 90, y: m.labelY - 13, width: 180, height: 26 }, value: m.label } : null
    }
    return null
  }, [editing, doc, seqLayout])

  // ── Barra contextual de arista ───────────────────────────────────────────
  const edgeBar = (() => {
    if (!edit || editing || selection.length !== 1 || selection[0].kind !== 'edge') return null
    const id = selection[0].id
    if (isSeq) {
      const m = seqLayout?.messages.find((x) => x.id === id)
      const msg = doc.sequence?.messages.find((x) => x.id === id)
      if (!m || !msg) return null
      return (
        <EdgeContextBar
          x={((m.x1 + m.x2) / 2) * zoom + pan.x}
          y={m.y * zoom + pan.y}
          messageKind={msg.kind === 'self' ? undefined : msg.kind}
          onMessageKind={(k) => store.commit((d) => A.setMessageKind(d, id, k))}
          onEditLabel={() => store.setState({ editing: { kind: 'message', id } })}
          onDelete={() => (store.commit((d) => A.deleteSelection(d, selection)), select([]))}
        />
      )
    }
    const e = doc.edges.find((x) => x.id === id)
    if (!e) return null
    const st = resolveEdgeStyle(doc.type, e)
    const r = findRoute(doc, e.id)
    if (!r) return null
    const p = labelPosition(r, 'center', 0)
    return (
      <EdgeContextBar
        x={p.x * zoom + pan.x}
        y={p.y * zoom + pan.y}
        style={st}
        onPattern={(pattern) => store.commit((d) => A.updateEdge(d, id, { pattern }))}
        onGeometry={(geometry) => store.commit((d) => A.updateEdge(d, id, { geometry, points: undefined, routeKey: undefined }))}
        onHead={(arrowEnd) => store.commit((d) => A.updateEdge(d, id, { arrowEnd }))}
        onEditLabel={() => store.setState({ editing: { kind: 'edge', id } })}
        onDelete={() => (store.commit((d) => A.deleteSelection(d, selection)), select([]))}
      />
    )
  })()

  // ── Búsqueda ─────────────────────────────────────────────────────────────
  const matches = useMemo(() => {
    const q = search.query.trim().toLowerCase()
    if (!q) return [] as { id: string; x: number; y: number }[]
    if (seqLayout) return seqLayout.participants.filter((p) => p.label.toLowerCase().includes(q)).map((p) => ({ id: p.id, x: p.cx, y: p.y + p.height / 2 }))
    return doc.nodes
      .filter((n) => n.label.toLowerCase().includes(q) || (n.rows ?? []).some((r) => r.name.toLowerCase().includes(q)))
      .map((n) => {
        const b = nodeBox(n, doc.type)
        return { id: n.id, x: b.x + b.width / 2, y: b.y + b.height / 2 }
      })
  }, [search.query, doc, seqLayout])
  const goMatch = (i: number) => {
    if (!matches.length) return
    const k = ((i % matches.length) + matches.length) % matches.length
    const m = matches[k]
    store.setState({ search: { ...store.getState().search, index: k }, selection: [{ kind: 'node', id: m.id }] })
    centerOn(m.x, m.y)
  }

  const showMinimap = !isSeq && doc.nodes.length > 12 && (interactive || zoom < readZoom - 0.001 || userView.current)

  return (
    <div
      ref={containerRef}
      className="dt-diagram"
      tabIndex={0}
      aria-label={`Diagrama: ${doc.title}`}
      role="application"
      onKeyDown={onKeyDown}
      style={{
        height: fullscreen ? '100%' : height,
        flex: fullscreen ? 1 : undefined,
        overflow: 'hidden',
        background: v('canvas'),
        border: fullscreen ? 'none' : `1px solid ${v('border')}`,
        borderRadius: fullscreen ? 0 : 10,
        touchAction: interactive ? 'none' : 'pan-y',
      }}
    >
      <svg ref={svgRef} width="100%" height="100%" onPointerDown={onBackgroundDown} style={{ cursor: drag.current?.kind === 'pan' ? 'grabbing' : 'default' }}>
        <defs>
          <pattern id={`${uid}-grid`} width={16} height={16} patternUnits="userSpaceOnUse">
            <circle cx={1} cy={1} r={0.9} style={{ fill: v('grid') }} />
          </pattern>
          <MarkerDefs uid={uid} />
        </defs>
        <g data-dt-root="" transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
          <rect data-export="skip" x={-pan.x / zoom} y={-pan.y / zoom} width={size.w / zoom} height={(size.h || 400) / zoom} style={{ fill: `url(#${uid}-grid)` }} />
          {seqLayout ? (
            <SequenceView
              layout={seqLayout}
              uid={uid}
              selected={selIds}
              traced={seqTrace}
              editMode={edit}
              onSelect={(kind, id, ev) => {
                ev.stopPropagation()
                containerRef.current?.focus({ preventScroll: true })
                select([{ kind: kind === 'participant' ? 'node' : 'edge', id }])
              }}
              onEditText={(kind, id) => edit && store.setState({ editing: { kind, id } })}
              onHover={(id) => store.setState({ hover: id ? { kind: 'node', id } : null })}
            />
          ) : (
            <>
              <GroupLayer
                groups={doc.groups}
                selected={selIds}
                dim={false}
                editMode={edit}
                onPointerDown={(e, g) => {
                  if (e.button !== 0) return
                  e.stopPropagation()
                  containerRef.current?.focus({ preventScroll: true })
                  select([{ kind: 'group', id: g.id }])
                  if (!edit || g.kind === 'swimlane') return
                  store.beginTransaction()
                  drag.current = { kind: 'group', sx: e.clientX, sy: e.clientY, id: g.id, base: store.getState().doc, moved: false }
                }}
                onDoubleClick={(g) => edit && store.setState({ editing: { kind: 'group', id: g.id } })}
              />
              <EdgeLayer
                doc={doc}
                uid={uid}
                trace={trace}
                selected={selIds}
                animateTrace={!!hover && traceItem === hover}
                editMode={edit}
                part="lines"
                onEdgePointerDown={(e, edge) => {
                  if (e.button !== 0) return
                  e.stopPropagation()
                  containerRef.current?.focus({ preventScroll: true })
                  select([{ kind: 'edge', id: edge.id }])
                }}
                onEdgeDoubleClick={(e, edge) => {
                  if (!edit) return
                  e.stopPropagation()
                  store.setState({ editing: { kind: 'edge', id: edge.id } })
                }}
                onEdgeHover={(id) => store.setState({ hover: id ? { kind: 'edge', id } : null })}
              />
              <g className="dt-nodes">
                {doc.nodes.map((n) => {
                  const box = nodeBox(n, doc.type)
                  const sel = selIds.has(n.id)
                  const traced = trace?.nodes.has(n.id) ?? false
                  return (
                    <g
                      key={n.id}
                      className={`dt-node${sel ? ' dt-selected' : ''}${trace && !traced ? ' dt-dim' : ''}`}
                      data-node-id={n.id}
                      transform={`translate(${box.x},${box.y})`}
                      style={{ cursor: edit ? 'move' : n.ref?.componentId && onNavigate ? 'pointer' : 'default' }}
                      onPointerDown={(e) => onNodeDown(e, n)}
                      onDoubleClick={(e) => onNodeDouble(e, n)}
                      onPointerEnter={() => store.setState({ hover: { kind: 'node', id: n.id } })}
                      onPointerLeave={() => store.setState({ hover: null })}
                    >
                      <title>{n.ref?.componentId && onNavigate ? `${n.label} · Ctrl+Clic para abrir en Código` : n.label}</title>
                      <NodeView
                        node={n}
                        type={doc.type}
                        box={box}
                        uid={uid}
                        selected={sel}
                        traced={traced}
                        editMode={edit}
                        showLocks={showLocks && (doc.live?.showLocks ?? true)}
                        onToggleCollapse={(id) => store.commit((d) => A.toggleCollapse(d, id))}
                      />
                    </g>
                  )
                })}
              </g>
              <EdgeLayer
                doc={doc}
                uid={uid}
                trace={trace}
                selected={selIds}
                animateTrace={!!hover && traceItem === hover}
                editMode={edit}
                part="labels"
                onEdgePointerDown={(e, edge) => {
                  if (e.button !== 0) return
                  e.stopPropagation()
                  containerRef.current?.focus({ preventScroll: true })
                  select([{ kind: 'edge', id: edge.id }])
                }}
                onEdgeDoubleClick={(e, edge) => {
                  if (!edit) return
                  e.stopPropagation()
                  store.setState({ editing: { kind: 'edge', id: edge.id } })
                }}
                onEdgeHover={(id) => store.setState({ hover: id ? { kind: 'edge', id } : null })}
              />
            </>
          )}
          <OverlayLayer
            doc={doc}
            selected={selIds}
            guides={guides}
            connecting={connecting}
            zoom={zoom}
            editMode={edit}
            onNotePointerDown={(e, n) => {
              if (e.button !== 0) return
              e.stopPropagation()
              containerRef.current?.focus({ preventScroll: true })
              select([{ kind: 'note', id: n.id }])
              if (!edit) return
              store.beginTransaction()
              drag.current = { kind: 'note', sx: e.clientX, sy: e.clientY, id: n.id, start: { x: n.x, y: n.y }, base: store.getState().doc, moved: false }
            }}
            onNoteDoubleClick={(n) => edit && store.setState({ editing: { kind: 'note', id: n.id } })}
          />
          {editing && editBox && (
            <InlineTextEditor
              key={`${editing.kind}:${editing.id}:${editing.rowId ?? ''}`}
              box={editBox.box}
              value={editBox.value}
              mono={editBox.mono}
              multiline={editBox.multiline}
              onCommit={(text) => {
                if (text !== editBox.value) store.commit((d) => A.setLabel(d, editing, text))
                store.setState({ editing: null })
                containerRef.current?.focus({ preventScroll: true })
              }}
              onCancel={() => {
                store.setState({ editing: null })
                containerRef.current?.focus({ preventScroll: true })
              }}
            />
          )}
        </g>
      </svg>

      {edgeBar}

      {search.open && (
        <div className="dt-toolbar" style={{ position: 'absolute', left: 10, top: 10, zIndex: 6 }} onPointerDown={(e) => e.stopPropagation()}>
          <Search size={14} strokeWidth={1.5} style={{ color: v('muted'), margin: '0 4px' }} />
          <input
            autoFocus
            className="dt-input"
            style={{ width: 180, border: 0, background: 'transparent' }}
            placeholder="Buscar en el diagrama"
            aria-label="Buscar en el diagrama"
            value={search.query}
            onChange={(e) => store.setState({ search: { open: true, query: e.target.value, index: 0 } })}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter') goMatch(e.shiftKey ? search.index - 1 : store.getState().selection.length ? search.index + 1 : 0)
              if (e.key === 'Escape') {
                store.setState({ search: { ...search, open: false } })
                containerRef.current?.focus({ preventScroll: true })
              }
            }}
          />
          <span className="dt-mono" style={{ fontSize: 11, color: v('muted'), minWidth: 36, textAlign: 'right' }}>
            {matches.length ? `${search.index + 1}/${matches.length}` : '0/0'}
          </span>
          <button type="button" className="dt-btn" aria-label="Cerrar búsqueda" onClick={() => store.setState({ search: { ...search, open: false } })}>
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {showMinimap && <Minimap doc={doc} bounds={bounds} zoom={zoom} pan={pan} size={size} open={miniOpen} onToggle={() => setMiniOpen((o) => !o)} onCenter={centerOn} selected={selIds} />}
    </div>
  )
}

function Minimap({ doc, bounds, zoom, pan, size, open, onToggle, onCenter, selected }: { doc: DiagramDocument; bounds: Box; zoom: number; pan: Point; size: { w: number; h: number }; open: boolean; onToggle: () => void; onCenter: (x: number, y: number) => void; selected: Set<string> }) {
  const W = 168
  const H = 112
  const pad = 40
  const bx = bounds.x - pad
  const by = bounds.y - pad
  const bw = bounds.width + 2 * pad
  const bh = bounds.height + 2 * pad
  const k = Math.min(W / bw, H / bh)
  const vx = (-pan.x / zoom - bx) * k
  const vy = (-pan.y / zoom - by) * k
  const vw = (size.w / zoom) * k
  const vh = (size.h / zoom) * k
  return (
    <div className="dt-toolbar" style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'column', alignItems: 'stretch', padding: 4, zIndex: 4 }} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className="dt-btn" aria-expanded={open} aria-label={open ? 'Ocultar mini-mapa' : 'Mostrar mini-mapa'} onClick={onToggle} style={{ justifyContent: 'space-between' }}>
        <MapIcon size={13} strokeWidth={1.5} />
        {open && <ChevronDown size={13} strokeWidth={1.5} />}
      </button>
      {open && (
        <svg
          width={W}
          height={H}
          style={{ background: v('canvas'), borderRadius: 6, cursor: 'pointer' }}
          onPointerDown={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
            onCenter(bx + (e.clientX - r.left) / k, by + (e.clientY - r.top) / k)
          }}
        >
          {doc.groups.map((g) => g.width && <rect key={g.id} x={((g.x ?? 0) - bx) * k} y={((g.y ?? 0) - by) * k} width={g.width * k} height={(g.height ?? 0) * k} style={{ fill: 'none', stroke: v('border') }} />)}
          {doc.nodes.map((n) => {
            const b = nodeBox(n, doc.type)
            return <rect key={n.id} x={(b.x - bx) * k} y={(b.y - by) * k} width={Math.max(2, b.width * k)} height={Math.max(2, b.height * k)} rx={1.5} style={{ fill: selected.has(n.id) ? v('accent') : v('line') }} />
          })}
          <rect x={vx} y={vy} width={vw} height={vh} style={{ fill: v('accent'), fillOpacity: 0.08, stroke: v('accent'), strokeWidth: 1 }} />
        </svg>
      )}
    </div>
  )
}

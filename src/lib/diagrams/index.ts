/** @devtool/diagrams v1.0 · API pública. */
import './diagrams.css'

export * from './types'
export * from './themes'
export { createTemplate, TEMPLATE_LABEL, TEMPLATE_DESCRIPTION } from './templates'
export { createDiagramStore, useDiagramStore, type DiagramStore, type DiagramState, type SelectionItem, type ViewportController } from './store'

export { layoutDiagram, needsLayout, fitGroups } from './layout/elkLayout'
export { layoutSequence, type SequenceLayout } from './layout/sequenceLayout'
export { measureNode, nodeBox, contentBounds, textWidth } from './layout/geometry'

export { DiagramCanvas, type DiagramCanvasProps } from './render/DiagramCanvas'
export { StaticDiagramContent } from './render/StaticDiagram'
export { traceFrom } from './render/tracing'

export { DiagramEditor, type DiagramEditorProps } from './editor/DiagramEditor'
export { ExportPopover } from './editor/ExportPopover'
export { LivePickerModal } from './editor/LivePickerModal'
export * as diagramActions from './editor/actions'

export { buildLiveDocument, syncLiveDocument, applyLiveSelection, liveClosure, pickerItems } from './live/syncWorkspace'
export type { WorkspaceSnapshot, WsComponent, WsErGraph, WsErColumn, WsDependency, WsClass, SyncReport } from './live/syncWorkspace'
export { migrateMermaid, convertMermaidBlocks, detectMermaidKind, type MigrationResult } from './live/mermaidMigrator'

export { buildExportSvg, downloadSvg, exportBounds, type SvgExportOptions, type ExportTheme } from './export/exportSvg'
export { renderPngBlob, downloadPng, copyPng, type PngExportOptions } from './export/exportPng'

export { DocsDiagramBlock, InsertDiagramMenu, MermaidLegacyBanner } from './docs/DocsComponents'
export { DT_DIAGRAM_KIND, isDtDiagram, isLegacyMermaid, fromDiagramOut, toDiagramOut, migrateDiagramOut, extractFencedBlocks, replaceDiagramBlock, insertDiagramBlock, type DiagramOutLike } from './docs/persistence'

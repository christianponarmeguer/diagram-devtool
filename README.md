# @devtool/diagrams v1.0

Librería de diagramas SVG nativa (React + `elkjs`) para reemplazar Mermaid en la pestaña **Docs** de DevTool.
Estética Precision Studio (oscuro Grafito-Pizarra / claro Swiss Daylight) consumiendo los tokens `--color-*` de DevTool.

- 8 tipos: `er`, `class`, `lineage`, `deps`, `flow` (+ carriles), `state`, `architecture` (C4), `sequence`.
- Render, pan/zoom, edición directa y motor de secuencia 100 % React + SVG. Cero Mermaid y cero React Flow.
- Única dependencia de runtime: `elkjs`. Peer: `react`, `react-dom`, `lucide-react`.

## Comandos

```bash
npm install
npm run dev        # playground en http://localhost:5173 (los 8 tipos, modo vivo simulado, migrador)
npm test           # Vitest (47 pruebas)
npm run build      # tsc + build de librería (dist/index.js, dist/diagrams.css, dist/types)
```

## Estructura (`src/lib/diagrams/`)

| Capa | Archivos |
|---|---|
| Núcleo | `types.ts` (DiagramDocument v1), `themes.ts`, `templates.ts`, `store.ts` |
| Layout | `layout/elkLayout.ts` (layered, ORTHOGONAL, puertos por fila, anidados, `pinned`), `layout/sequenceLayout.ts`, `layout/geometry.ts` |
| Render | `render/DiagramCanvas.tsx`, `EdgeLayer.tsx`, `OverlayLayer.tsx`, `GroupLayer.tsx`, `StaticDiagram.tsx`, `paths.ts`, `tracing.ts`, `nodes/*` |
| Editor | `editor/DiagramEditor.tsx`, `DocsDiagramToolbar.tsx`, `EdgeContextBar.tsx`, `InlineTextEditor.tsx`, `LivePickerModal.tsx`, `ExportPopover.tsx`, `actions.ts` |
| Vivo | `live/syncWorkspace.ts`, `live/mermaidMigrator.ts` |
| Exportación | `export/exportSvg.ts`, `export/exportPng.ts` |
| Docs | `docs/persistence.ts`, `docs/DocsComponents.tsx` |

## Uso mínimo

```tsx
import { DocsDiagramBlock } from '@devtool/diagrams'
import '@devtool/diagrams/styles.css'

<DocsDiagramBlock source={diagram.source} onSaveSource={(src) => save({ ...diagram, source: src })} />
```

## Atajos (modo edición)

| Tecla | Acción |
|---|---|
| Doble clic / `F2` | Editar texto (nodo, fila "nombre tipo", arista, grupo, nota) |
| `Tab` / `Enter` | Hijo conectado / hermano |
| `Supr` / `Retroceso` | Eliminar selección |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Deshacer / Rehacer |
| `Ctrl+F` | Buscar en el lienzo |
| `Ctrl+S` | Guardar |
| Flechas (`Shift` = 1 px) | Mover selección 8 px |
| `Alt` al arrastrar | Sin Smart Guides |
| `Ctrl+Rueda` | Zoom (en cualquier modo) |
| `Ctrl+Clic` en nodo con `ref.componentId` | Abrir en Código |

Ver `INTEGRATION.md` para conectarlo a DevTool.

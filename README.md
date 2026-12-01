# @devtool/diagrams v1.0.1

Librería de diagramas SVG nativa (React + `elkjs`) para reemplazar Mermaid en la pestaña **Docs** de DevTool.
Estética Precision Studio (oscuro Grafito-Pizarra / claro Swiss Daylight) consumiendo los tokens `--color-*` de DevTool.

- 8 tipos: `er`, `class`, `lineage`, `deps`, `flow` (+ carriles), `state`, `architecture` (C4), `sequence`.
- Render, pan/zoom, edición directa y motor de secuencia 100 % React + SVG. Cero Mermaid y cero React Flow.
- Única dependencia de runtime: `elkjs`. Peer: `react`, `react-dom`, `lucide-react`.

## Comandos

```bash
npm install
npm run dev        # playground en http://localhost:5173 (los 8 tipos, modo vivo simulado, migrador)
npm test           # Vitest (54 pruebas)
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

Ver `INTEGRATION.md` para conectarlo a DevTool. La hoja de muestras se genera con `npm run dev` y abriendo `/samples.html` (imprimible a PDF, A4 horizontal).

## Créditos

- **Producto, especificación y dirección técnica:** Christian Ponce — DevTool.
- **Desarrollo:** Claude (Anthropic), modelo Claude Opus 5.5, trabajando con Claude Code, a partir de la especificación de Christian Ponce:
  arquitectura de la librería, motores de layout (adaptador `elkjs` y motor de secuencia propio), render SVG de los 8 tipos,
  edición directa, modo vivo, migrador de Mermaid, exportación SVG/PNG, pruebas Vitest, playground, hoja de muestras y el pulido visual de la v1.0.1.
- **Bibliotecas de terceros:** [elkjs](https://github.com/kieler/elkjs) (EPL-2.0), [lucide-react](https://lucide.dev) (ISC), React, Vite, Vitest; tipografías Inter y JetBrains Mono (SIL OFL) vía Fontsource.

## Licencia

AGPL-3.0-or-later, igual que DevTool.

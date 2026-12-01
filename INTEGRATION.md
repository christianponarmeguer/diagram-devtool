# Integración en DevTool

La librería vive aparte; para usarla en `frontend/` hay dos caminos:

1. **Copiar** `src/lib/diagrams/` a `frontend/src/lib/diagrams/` (mismo path que la especificación) e instalar `elkjs`.
2. **Paquete**: `npm run build` y referenciar `@devtool/diagrams` (dist + `styles.css`).

En ambos casos se importa una vez `diagrams.css` (o `@devtool/diagrams/styles.css`).
**No** importes `src/styles/tokens.css`: DevTool ya define las variables `--color-*` en `src/styles/index.css`.

## 1. Persistencia (sin migración de backend)

Docs guarda diagramas como `DiagramOut { id, kind, title, source }` vía `loadDiagrams` / `saveDiagrams`.
Un diagrama nuevo se guarda con `kind = 'dt-diagram'` y `source` = JSON de `DiagramDocument`:

```ts
import { DT_DIAGRAM_KIND, toDiagramOut, isDtDiagram, isLegacyMermaid, migrateDiagramOut } from '@/lib/diagrams'
```

Para Markdown con bloques cercados existen `extractFencedBlocks`, `replaceDiagramBlock` e `insertDiagramBlock`
(solo tocan el bloque indicado).

## 2. `DiagramsSection.tsx`

```tsx
import { DocsDiagramBlock, InsertDiagramMenu, MermaidLegacyBanner, toDiagramOut, isDtDiagram, uid } from '@/lib/diagrams'

// Por cada diagrama custom:
isDtDiagram(d) ? (
  <DocsDiagramBlock
    source={d.source}
    workspace={snapshot}               // modo vivo (opcional)
    onSaveSource={(source, doc) => save(list.map((x) => (x.id === d.id ? { ...x, title: doc.title, source } : x)))}
    onNavigate={(node) => openCode(node.ref!.componentId!, node.ref?.line)}
  />
) : (
  <>
    <MermaidLegacyBanner source={d.source} title={d.title} onConvert={(doc) => save(list.map((x) => (x.id === d.id ? toDiagramOut(doc, d.id) : x)))} />
    <MermaidView … />   {/* hasta convertir */}
  </>
)

// Barra de Docs:
<InsertDiagramMenu workspace={snapshot} liveType={project.isSql ? 'er' : 'deps'} onInsert={(doc) => save([...list, toDiagramOut(doc, uid('d'))])} />
```

Los diagramas **auto** (generados por el backend en Mermaid) pueden seguir con `MermaidView` o convertirse al vuelo con `migrateMermaid(source)` sin guardar.

## 3. Snapshot del workspace (modo vivo)

`WorkspaceSnapshot` es un contrato de datos; se arma desde `useWorkspaceStore` con los formatos de la API:

| Campo | Origen en DevTool |
|---|---|
| `components` | componentes del proyecto (`id`, `name`, `kind` TABLE/VIEW/FUNCTION/TRIGGER/FILE, `schema`, `lock: { user }`) |
| `er` | `ErGraphOut` tal cual (FK: `source` = referenciada, `target` = hija; `flows` de vistas) |
| `dependencies` | grafo de `analysis.py` (`source` depende de `target`, `kind` fk/reads/calls/trigger_on/imports…) |
| `classes` | **sin endpoint todavía**: contrato propuesto `WsClass` (atributos, métodos, `extends`, `implements`) |

Cada vez que el snapshot cambia (WebSocket `TREE_CHANGED`, bloqueos), `DiagramEditor` sincroniza sin destruir:
conserva posiciones, `pinned`, notas, grupos y estilos manuales; lo eliminado queda con `ref.stale = true`.

## 4. Desinstalar Mermaid

Cuando no queden bloques legados: quitar `mermaid` de `package.json`, `src/lib/mermaid.ts`,
`components/diagrams/MermaidView.tsx` y la exportación a Mermaid del ER.

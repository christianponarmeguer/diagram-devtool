/** Plantillas de 1 clic para los 8 tipos. Sin posiciones: el primer render ejecuta el layout. */
import type { DiagramDocument, DiagramRow, DiagramType } from './types'
import { DIAGRAM_SCHEMA_VERSION } from './types'

const col = (id: string, name: string, type: string, badges: DiagramRow['badges'] = [], extra: Partial<DiagramRow> = {}): DiagramRow => ({ id, name, type, badges, ...extra })

const base = (type: DiagramType, title: string): DiagramDocument => ({ version: DIAGRAM_SCHEMA_VERSION, type, title, nodes: [], edges: [], groups: [], notes: [] })

export const TEMPLATE_LABEL: Record<DiagramType, string> = {
  er: 'Entidad-relación',
  class: 'Clases',
  lineage: 'Linaje de datos',
  deps: 'Dependencias',
  flow: 'Flujo',
  state: 'Estados',
  architecture: 'Arquitectura (C4)',
  sequence: 'Secuencia',
}

export const TEMPLATE_DESCRIPTION: Record<DiagramType, string> = {
  er: 'Tablas, columnas PK/FK y cardinalidad',
  class: 'Atributos, métodos, herencia e interfaces',
  lineage: 'Origen → Transformación → Destino por campo',
  deps: 'Tablas, vistas, triggers, funciones y archivos',
  flow: 'Inicio, procesos, decisiones y carriles',
  state: 'Estados y transiciones con condición',
  architecture: 'Zonas anidadas y servicios',
  sequence: 'Actores, mensajes y fragmentos',
}

export function createTemplate(type: DiagramType): DiagramDocument {
  const d = base(type, TEMPLATE_LABEL[type])
  switch (type) {
    case 'er':
      d.nodes = [
        { id: 'cliente', label: 'cliente', kind: 'table', schema: 'public', rows: [col('id', 'id', 'bigint', ['PK']), col('rfc', 'rfc', 'varchar(13)', ['UQ', 'NN']), col('nombre', 'nombre', 'text', ['NN'])] },
        { id: 'factura', label: 'factura', kind: 'table', schema: 'public', rows: [col('id', 'id', 'bigint', ['PK']), col('cliente_id', 'cliente_id', 'bigint', ['FK', 'NN']), col('total', 'total', 'numeric(12,2)'), col('emitida', 'emitida', 'timestamptz')] },
        { id: 'predio', label: 'predio', kind: 'table', schema: 'catastro', rows: [col('id', 'id', 'bigint', ['PK']), col('cliente_id', 'cliente_id', 'bigint', ['FK']), col('geom', 'geom', 'geometry(MultiPolygon,4326)', [], { spatial: { srid: 4326, geometry: 'MultiPolygon' } })] },
      ]
      d.edges = [
        { id: 'e1', source: 'factura', target: 'cliente', sourcePort: 'cliente_id', targetPort: 'id', label: '1:N · cliente_id', kind: 'fk' },
        { id: 'e2', source: 'predio', target: 'cliente', sourcePort: 'cliente_id', targetPort: 'id', label: '1:N · cliente_id', kind: 'fk', pattern: 'dashed' },
      ]
      break
    case 'class':
      d.nodes = [
        { id: 'repo', label: 'Repositorio', kind: 'interface', rows: [col('m1', 'obtener(id)', 'T', [], { section: 'methods', visibility: '+' }), col('m2', 'guardar(x)', 'void', [], { section: 'methods', visibility: '+' })] },
        { id: 'base', label: 'Entidad', kind: 'abstract', rows: [col('a1', 'id', 'int', [], { section: 'attributes', visibility: '#' }), col('m1', 'validar()', 'bool', [], { section: 'methods', visibility: '+' })] },
        { id: 'factura', label: 'Factura', kind: 'class', rows: [col('a1', 'total', 'float', [], { section: 'attributes', visibility: '-' }), col('a2', 'tasa', 'float', [], { section: 'attributes', visibility: '-' }), col('m1', 'calcular()', 'float', [], { section: 'methods', visibility: '+' })] },
        { id: 'frepo', label: 'FacturaRepo', kind: 'class', rows: [col('m1', 'obtener(id)', 'Factura', [], { section: 'methods', visibility: '+' })] },
      ]
      d.edges = [
        { id: 'e1', source: 'factura', target: 'base', kind: 'inherit' },
        { id: 'e2', source: 'frepo', target: 'repo', kind: 'implement' },
        { id: 'e3', source: 'frepo', target: 'factura', kind: 'association', label: 'usa' },
      ]
      break
    case 'lineage':
      d.nodes = [
        { id: 'src', label: 'factura', kind: 'source', subtitle: 'Origen · tabla', rows: [col('total', 'total', 'numeric'), col('cliente_id', 'cliente_id', 'bigint'), col('emitida', 'emitida', 'timestamptz')] },
        { id: 'tx', label: 'fn_resumen_mensual', kind: 'transform', subtitle: 'Transformación · función', rows: [col('mes', 'mes', 'date'), col('monto', 'monto', 'numeric')] },
        { id: 'dst', label: 'v_ventas_mes', kind: 'target', subtitle: 'Destino · vista', rows: [col('mes', 'mes', 'date'), col('monto', 'monto', 'numeric')] },
      ]
      d.edges = [
        { id: 'e1', source: 'src', target: 'tx', sourcePort: 'emitida', targetPort: 'mes' },
        { id: 'e2', source: 'src', target: 'tx', sourcePort: 'total', targetPort: 'monto' },
        { id: 'e3', source: 'tx', target: 'dst', sourcePort: 'mes', targetPort: 'mes' },
        { id: 'e4', source: 'tx', target: 'dst', sourcePort: 'monto', targetPort: 'monto' },
      ]
      break
    case 'deps':
      d.nodes = [
        { id: 't', label: 'factura', kind: 'table' },
        { id: 'v', label: 'v_saldos', kind: 'view' },
        { id: 'tg', label: 'tg_factura_audit', kind: 'trigger' },
        { id: 'f', label: 'fn_audit()', kind: 'function' },
        { id: 'py', label: 'facturas/servicio.py', kind: 'file' },
      ]
      d.edges = [
        { id: 'e1', source: 't', target: 'v' },
        { id: 'e2', source: 't', target: 'tg' },
        { id: 'e3', source: 'tg', target: 'f' },
        { id: 'e4', source: 'py', target: 't', pattern: 'dashed', label: 'indirecta' },
      ]
      break
    case 'flow':
      d.groups = [
        { id: 'l1', label: 'Cliente', kind: 'swimlane' },
        { id: 'l2', label: 'Sistema', kind: 'swimlane' },
      ]
      d.nodes = [
        { id: 'ini', label: 'Inicio', shape: 'terminal', groupId: 'l1' },
        { id: 'cap', label: 'Captura factura', shape: 'process', groupId: 'l1' },
        { id: 'val', label: '¿RFC válido?', shape: 'decision', groupId: 'l2' },
        { id: 'tim', label: 'Timbrar CFDI', shape: 'process', groupId: 'l2' },
        { id: 'err', label: 'Mostrar error', shape: 'process', groupId: 'l1' },
        { id: 'fin', label: 'Fin', shape: 'terminal', groupId: 'l2' },
      ]
      d.edges = [
        { id: 'e1', source: 'ini', target: 'cap' },
        { id: 'e2', source: 'cap', target: 'val' },
        { id: 'e3', source: 'val', target: 'tim', label: 'Sí' },
        { id: 'e4', source: 'val', target: 'err', label: 'No' },
        { id: 'e5', source: 'tim', target: 'fin' },
        { id: 'e6', source: 'err', target: 'cap', pattern: 'dashed' },
      ]
      break
    case 'state':
      d.nodes = [
        { id: 's0', label: '', shape: 'initial' },
        { id: 'bor', label: 'Borrador', shape: 'state' },
        { id: 'rev', label: 'En revisión', shape: 'state' },
        { id: 'apr', label: 'Aprobado', shape: 'state' },
        { id: 'obs', label: 'Con observaciones', shape: 'state' },
        { id: 'sf', label: '', shape: 'final' },
      ]
      d.edges = [
        { id: 'e1', source: 's0', target: 'bor' },
        { id: 'e2', source: 'bor', target: 'rev', label: 'enviar' },
        { id: 'e3', source: 'rev', target: 'apr', label: '[sin observaciones]' },
        { id: 'e4', source: 'rev', target: 'obs', label: '[con observaciones]' },
        { id: 'e5', source: 'obs', target: 'bor', label: 'corregir' },
        { id: 'e6', source: 'apr', target: 'sf' },
      ]
      break
    case 'architecture':
      d.groups = [
        { id: 'vpc', label: 'VPC / Backend', kind: 'zone' },
        { id: 'data', label: 'Datos', kind: 'zone', parentId: 'vpc' },
      ]
      d.nodes = [
        { id: 'u', label: 'Usuario', icon: 'user', subtitle: 'navegador' },
        { id: 'api', label: 'API', icon: 'api', subtitle: 'FastAPI', groupId: 'vpc' },
        { id: 'q', label: 'Cola de análisis', icon: 'queue', subtitle: 'worker', groupId: 'vpc' },
        { id: 'pg', label: 'PostgreSQL', icon: 'database', subtitle: 'PostGIS 3', groupId: 'data' },
        { id: 'vk', label: 'Valkey', icon: 'cache', subtitle: 'cache · pub/sub', groupId: 'data' },
      ]
      d.edges = [
        { id: 'e1', source: 'u', target: 'api', label: 'HTTPS / WS' },
        { id: 'e2', source: 'api', target: 'pg', label: 'SQL' },
        { id: 'e3', source: 'api', target: 'vk' },
        { id: 'e4', source: 'api', target: 'q', pattern: 'dashed', label: 'encola' },
        { id: 'e5', source: 'q', target: 'pg' },
      ]
      break
    case 'sequence':
      d.sequence = {
        participants: [
          { id: 'u', label: 'Usuario', kind: 'actor' },
          { id: 'ui', label: 'Workspace' },
          { id: 'api', label: 'API' },
          { id: 'db', label: 'PostgreSQL', kind: 'database' },
        ],
        messages: [
          { id: 'm1', from: 'u', to: 'ui', label: 'Guardar', kind: 'sync' },
          { id: 'm2', from: 'ui', to: 'api', label: 'PUT /components/{id}', kind: 'sync' },
          { id: 'm3', from: 'api', to: 'api', label: 'validar DDL', kind: 'self' },
          { id: 'm4', from: 'api', to: 'db', label: 'UPDATE component', kind: 'sync' },
          { id: 'm5', from: 'db', to: 'api', label: 'ok', kind: 'return' },
          { id: 'm6', from: 'api', to: 'ui', label: '200 OK', kind: 'return' },
          { id: 'm7', from: 'api', to: 'ui', label: '422 · línea y motivo', kind: 'return' },
          { id: 'm8', from: 'ui', to: 'u', label: 'aviso', kind: 'async' },
        ],
        fragments: [{ id: 'f1', kind: 'alt', label: 'DDL válido', startId: 'm4', endId: 'm7', branches: [{ label: 'inválido', startId: 'm7' }] }],
      }
      break
  }
  return d
}

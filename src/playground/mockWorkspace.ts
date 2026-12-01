import type { WorkspaceSnapshot } from '../lib/diagrams'

const col = (name: string, type: string, o: Partial<{ pk: boolean; fk: boolean; nullable: boolean; unique: boolean }> = {}) => ({ name, type, pk: !!o.pk, fk: !!o.fk, nullable: o.nullable ?? !o.pk, unique: o.unique })

export const MOCK_WORKSPACE: WorkspaceSnapshot = {
  components: [
    { id: 'cliente', name: 'cliente', kind: 'TABLE', schema: 'public' },
    { id: 'factura', name: 'factura', kind: 'TABLE', schema: 'public', lock: { user: 'ana' } },
    { id: 'partida', name: 'partida', kind: 'TABLE', schema: 'public' },
    { id: 'predio', name: 'predio', kind: 'TABLE', schema: 'catastro' },
    { id: 'v_saldos', name: 'v_saldos', kind: 'VIEW', schema: 'public' },
    { id: 'tg_audit', name: 'tg_factura_audit', kind: 'TRIGGER', schema: 'public' },
    { id: 'fn_audit', name: 'fn_audit', kind: 'FUNCTION', schema: 'public' },
  ],
  er: {
    nodes: [
      { id: 'cliente', data: { name: 'cliente', schema: 'public', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('rfc', 'varchar(13)', { nullable: false, unique: true }), col('nombre', 'text', { nullable: false })] } },
      { id: 'factura', data: { name: 'factura', schema: 'public', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('cliente_id', 'bigint', { fk: true, nullable: false }), col('total', 'numeric(12,2)'), col('emitida', 'timestamptz')] } },
      { id: 'partida', data: { name: 'partida', schema: 'public', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('factura_id', 'bigint', { fk: true, nullable: false }), col('importe', 'numeric(12,2)')] } },
      { id: 'predio', data: { name: 'predio', schema: 'catastro', kind: 'table', columns: [col('id', 'bigint', { pk: true }), col('cliente_id', 'bigint', { fk: true }), col('geom', 'geometry(MultiPolygon,4326)')] } },
      { id: 'v_saldos', data: { name: 'v_saldos', schema: 'public', kind: 'view', columns: [{ ...col('cliente_id', 'bigint'), from: [{ relation: 'factura', column: 'cliente_id' }] }, { ...col('saldo', 'expr'), from: [{ relation: 'factura', column: 'total' }] }] } },
    ],
    edges: [
      { id: 'cliente->factura:cliente_id', source: 'cliente', target: 'factura', data: { columns: ['cliente_id'], ref_columns: ['id'] } },
      { id: 'factura->partida:factura_id', source: 'factura', target: 'partida', data: { columns: ['factura_id'], ref_columns: ['id'] } },
      { id: 'cliente->predio:cliente_id', source: 'cliente', target: 'predio', data: { columns: ['cliente_id'], ref_columns: ['id'] } },
    ],
    flows: [{ id: 'flow:factura->v_saldos', source: 'factura', target: 'v_saldos', data: { columns: ['cliente_id', 'total'] } }],
  },
  dependencies: [
    { source: 'factura', target: 'cliente', kind: 'fk' },
    { source: 'partida', target: 'factura', kind: 'fk' },
    { source: 'predio', target: 'cliente', kind: 'fk' },
    { source: 'v_saldos', target: 'factura', kind: 'reads' },
    { source: 'tg_audit', target: 'factura', kind: 'trigger_on' },
    { source: 'tg_audit', target: 'fn_audit', kind: 'executes' },
  ],
}

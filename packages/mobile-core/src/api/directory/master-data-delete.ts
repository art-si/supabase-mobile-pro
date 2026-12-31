export type DeleteReference = { name: string; summary: string; status: string; url?: string }
type Query = (path: string, body: Record<string, unknown>) => Promise<unknown>
type ReferenceSource = { rpc: string; body: Record<string, unknown>; checkTenantRole?: boolean }
type Link = (table: string, id: string) => string | undefined
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

// The same record query is used by multiple consumers. A consumer with a
// resource-specific endpoint supplies its own source instead of a table name.
async function resolveSource(request: Query, source: string | ReferenceSource, ids: string[]): Promise<ReferenceSource> {
  if (typeof source !== 'string' && !source.checkTenantRole) return source
  const admin = await request('/rest/v1/rpc/current_is_super', {})
  if (typeof admin !== 'boolean') throw Error('无法核实租户权限')
  if (typeof source !== 'string') return source
  return {
    rpc: admin ? 'get_platform_record_delete_dependency_details' : 'get_record_delete_dependency_details',
    body: { p_table: source, p_ids: ids, p_constraint: null },
  }
}

function reference(entry: Record<string, unknown>, link: Link): DeleteReference {
  function value(key: string) {
    const column = key.replace(/[A-Z]/g, char => '_' + char.toLowerCase())
    return String(entry[key] ?? entry[column] ?? '').trim()
  }
  const id = value('targetId') || value('recordId')
  const source = value('sourceTable') || value('dependencyCode')
  const number = value('recordNo')
  const summary = value('recordSummary')
  return {
    name: number || summary || source || '关联记录',
    summary: number ? summary : id,
    status: value('recordStatus'),
    url: uuid.test(id) ? link(source, id) : undefined,
  }
}

export async function readDeleteReferences(request: Query, source: string | ReferenceSource, ids: string[], link: Link) {
  const selected = new Set(ids)
  if (!ids.length || ids.some(id => !uuid.test(id)) || selected.size !== ids.length) throw Error('请重新选择记录')
  const { rpc, body } = await resolveSource(request, source, ids)
  if (!/^[a-z][a-z0-9_]*$/.test(rpc)) throw Error('引用检查接口无效')
  const refs: DeleteReference[] = []
  for (let page = 0; page < 100; page++) {
    const result = await request('/rest/v1/rpc/' + rpc + '?limit=200&offset=' + refs.length, body)
    if (!Array.isArray(result)) throw Error('引用检查结果不完整')
    if (!result.length) return refs
    for (const row of result) {
      if (!row || typeof row !== 'object' || !selected.has(row.resource_id ?? row.resourceId)) {
        throw Error('引用记录不匹配')
      }
      refs.push(reference(row, link))
    }
  }
  throw Error('关联记录过多，请减少选择后重试')
}

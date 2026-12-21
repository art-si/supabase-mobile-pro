export type Lookup = {
  code: string
  title: string
  list: string
  table: string
  permission: string
  searchable?: boolean
  fields: { key: string; label: string }[]
  features?: ModuleFeature[]
  filter?: { key: string; value: string }
}

export type ModuleFeature = { name: string; group: string; icon: string; lookup?: boolean; page?: string }

export const batchSize = 20
export const lookupTermLength = 64
const maxOffset = 100000

export function lookupTerm(term: string, offset: number) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > maxOffset || offset % batchSize ||
      typeof term !== 'string' || term.length > lookupTermLength || /[^a-zA-Z0-9\u4e00-\u9fff. /-]/.test(term)) {
    throw new LookupError('请输入有效的查询条件。')
  }
  return term.trim()
}

// The table, projection and optional fixed filter come from the trusted application definition.
export function lookupPath(spec: Lookup, term: string, offset: number) {
  const fields = spec.fields.map(field => field.key)
  const primary = fields[0]
  const query = lookupTerm(term, offset)
  let path = '/rest/v1/' + spec.table + '?select=id,status,' + fields.join(',') +
    '&order=' + primary + '.desc,id.desc&offset=' + offset + '&limit=' + (batchSize + 1)
  if (query) path += '&' + primary + '=ilike.*' + encodeURIComponent(query) + '*'
  if (spec.filter) path += '&' + spec.filter.key + '=eq.' + encodeURIComponent(spec.filter.value)
  return path
}

export class LookupError extends Error {}
export class LookupAccessDenied extends LookupError {}

export async function requireLookupPermission(spec: Lookup, call: (path: string, data: Record<string, unknown>) => Promise<unknown>) {
  if (await call('/rest/v1/rpc/current_has_permission', { p_permission: spec.permission }) !== true) {
    throw new LookupAccessDenied('当前账号没有查看权限。')
  }
}

import { readRecord } from '../../utils/data/api-values.ts'

type Params = Record<string, string | number | boolean | null | undefined>
export type LookupAction = {
  label: string
  permission: string
  statuses: string[]
  confirm: string
  rpc?: string
  idParam?: string
  args?: Params
  nextStatus?: string
  input?: { key: string; label: string }
}
export type LookupQuery = {
  table: string
  permission: string
  alternatePermission?: string
  requiredPermission?: string
  searchable?: boolean
  fields: { key: string; label: string; source?: string; labels?: Record<string, string | undefined>; columns?: { key: string; label: string; labels?: Record<string, string | undefined> }[] }[]
  filter?: { key: string; value: string }
  orderBy?: string
  summary?: boolean
  timeline?: { start: string; end: string }
  excludeDeleted?: boolean
  statusKey?: string
  statusLabels?: Record<string, string | undefined>
  listRpc?: string
  listArgs?: Params
  listPagination?: string
  listSearch?: string
  listMode?: string
  actions?: LookupAction[]
}

export type Lookup = LookupQuery & {
  code: string
  title: string
  list: string
  /** App-specific status labels and semantic colors shared across its queries. */
  statusTags?: Record<string, { label: string; tone: string } | undefined>
  features?: ModuleFeature[]
}

export type ModuleFeature = {
  name: string; group: string; icon: string; lookup?: boolean; page?: string; query?: LookupQuery
}

// Resolve only known menu entries. The route never supplies a table, projection or RPC.
export function featureLookup(spec: Lookup, name = ''): Lookup | undefined {
  if (!name || name === spec.list) return spec
  const feature = spec.features?.find(item => item.lookup && item.name === name)
  if (!feature?.query) return
  return { ...feature.query, title: spec.title, code: spec.code, list: feature.name, statusTags: spec.statusTags }
}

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
  const fields = spec.fields.map(field => field.source || field.key)
  const primary = spec.fields[0].key
  const query = lookupTerm(term, offset)
  const select = [...new Set(['id', spec.statusKey ?? 'status', ...fields].filter(Boolean))]
  let path = '/rest/v1/' + spec.table + '?select=' + select.join(',') +
    '&order=' + (spec.orderBy || primary) + (spec.timeline ? '.desc.nullslast' : '.desc') + ',id.desc&offset=' + offset + '&limit=' + (batchSize + 1)
  if (spec.excludeDeleted) path += '&deleted_at=is.null'
  if (query && spec.searchable !== false) path += '&' + primary + '=ilike.*' + encodeURIComponent(query) + '*'
  if (spec.filter) path += '&' + spec.filter.key + '=eq.' + encodeURIComponent(spec.filter.value)
  return path
}

export class LookupError extends Error {}
export class LookupAccessDenied extends LookupError {}

export async function requireLookupPermission(spec: Lookup, call: (path: string, data: Record<string, unknown>) => Promise<unknown>) {
  const granted = async (p_permission: string) => await call('/rest/v1/rpc/current_has_permission', { p_permission }) === true
  if (!await granted(spec.permission) && !(spec.alternatePermission && await granted(spec.alternatePermission))) {
    throw new LookupAccessDenied('当前账号没有查看权限。')
  }
  if (spec.requiredPermission && !await granted(spec.requiredPermission)) {
    throw new LookupAccessDenied('此功能还需要关联数据的查看权限，请联系管理员。')
  }
}

export type LookupCall = (path: string, data?: Record<string, unknown>, method?: 'PATCH') => Promise<unknown>
export type LookupRow = Record<string, unknown>
export type LookupPage = { rows: LookupRow[]; more: boolean; allowed?: string[] }

function scalar(row: LookupRow, path: string) {
  const value = path.split('.').reduce<unknown>((parent, key) => {
    const record = readRecord(parent)
    if (!record) return
    return record[key in record ? key : key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())]
  }, row)
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : null
}

function listParams(spec: Lookup, term: string, offset: number) {
  if (spec.listMode === 'page') {
    return { ...spec.listArgs, p_query: { current: offset / batchSize + 1, size: batchSize, keyword: term } }
  }
  const range = spec.listPagination === 'offset'
    ? { p_offset: offset, p_limit: batchSize + 1 }
    : { p_from: offset, p_to: offset + batchSize }
  return {
    ...spec.listArgs, ...range,
    ...(spec.searchable === false ? {} : { [spec.listSearch || 'p_keyword']: term || null })
  }
}

export async function readLookup(spec: Lookup, term: string, offset: number, call: LookupCall, interactive = false): Promise<LookupPage> {
  const query = lookupTerm(term, offset)
  await requireLookupPermission(spec, call)
  const data = spec.listRpc
    ? await call('/rest/v1/rpc/' + spec.listRpc, listParams(spec, query, offset))
    : await call(lookupPath(spec, query, offset))
  const result = readRecord(data)
  const records = Array.isArray(data) ? data : result?.records ?? result?.data
  if (!Array.isArray(records)) throw new LookupError('未能读取业务数据，请刷新。')
  const rows = records.slice(0, batchSize).map((raw, i) => {
    const row = readRecord(raw)
    if (!row) throw new LookupError('业务数据不完整，请刷新。')
    const status = scalar(row, spec.statusKey ?? 'status')
    const output: LookupRow = {}
    for (const field of spec.fields) {
      const items = row[field.key]
      const columns = field.columns
      output[field.key] = columns && Array.isArray(items)
        ? items.map(item => columns.map(col => {
          const value = scalar(readRecord(item) || {}, col.key)
          return col.label + ' ' + (col.labels?.[String(value)] ?? value ?? '—')
        }).join(' · ')).join('\n')
        : scalar(row, field.key)
      const label = field.labels?.[String(output[field.key])]
      if (typeof label === 'string') output[field.key] = label
    }
    // Untrusted preview frames receive positional IDs and a scalar projection only.
    output.id = interactive && typeof row.id === 'string' ? row.id : offset + i + 1
    output.status = status == null ? '' : String(status)
    return output
  })
  const more = records.length > batchSize || (records.length === batchSize && Number(result?.total) > offset + batchSize)
  if (!interactive || !spec.actions?.length) return { rows, more }
  const permissions = [...new Set(spec.actions.map(action => action.permission))]
  const grants = await Promise.all(permissions.map(p_permission => call('/rest/v1/rpc/current_has_permission', { p_permission })))
  return { rows, more, allowed: permissions.filter((_, i) => grants[i] === true) }
}

export async function executeLookupAction(spec: Lookup, row: LookupRow, label: string, call: LookupCall, note = '') {
  const action = spec.actions?.find(a => a.label === label && a.statuses.includes(String(row.status)))
  if (!action || typeof row.id !== 'string' || !row.id) throw new LookupError('单据状态已变更，请刷新列表。')
  await requireLookupPermission(spec, call)
  if (await call('/rest/v1/rpc/current_has_permission', { p_permission: action.permission }) !== true) {
    throw new LookupAccessDenied('当前账号没有此操作权限。')
  }
  if (action.rpc && action.idParam) {
    if (action.input && (!note.trim() || note.length > 300)) throw new LookupError('请填写' + action.input.label)
    const payload = action.input ? { p_payload: { [action.input.key]: note.trim() } } : {}
    const result = await call('/rest/v1/rpc/' + action.rpc, { ...action.args, ...payload, [action.idParam]: row.id })
    if (result === false || readRecord(result)?.success === false) throw new LookupError('操作未生效，请刷新并核对单据状态。')
    return
  }
  // #ifdef H5 || APP-HARMONY
  if (action.nextStatus && spec.table && !spec.statusKey) {
    let path = '/rest/v1/' + spec.table + '?select=id,status&id=eq.' + encodeURIComponent(row.id) +
      '&status=eq.' + encodeURIComponent(String(row.status))
    if (spec.filter) path += '&' + spec.filter.key + '=eq.' + encodeURIComponent(spec.filter.value)
    const result = await call(path, { status: action.nextStatus }, 'PATCH')
    if (Array.isArray(result) && result.length === 1 && result[0]?.id === row.id && result[0]?.status === action.nextStatus) return
  }
  // #endif
  throw new LookupError('操作未生效，请刷新并核对单据状态。')
}

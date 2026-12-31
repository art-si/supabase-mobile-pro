import { readRecordPages } from '../transport/record-pages.ts'

/**
 * Shared read-only adapter for the Web application's dictionary tables.
 * The consumer supplies its existing authenticated request and owns all grants,
 * session checks, allowed dictionary codes, caching and presentation fallbacks.
 */
export type WebDictionaryRequest = (path: string) => Promise<unknown>
export type WebDictionaryOption = { id: string; name: string; tagType?: string; color?: string }
type WebDictionaryTable = 'sys_dict_type' | 'sys_dictionary'
type Row = Record<string, unknown>

const section = 'dict_type_table'
const optionColumns = 'value,label,dict_type_table:sys_dict_type!inner(code,name)'
function record(value: unknown): Row | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined
}

function scalar(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  return (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'boolean' ? String(value) : ''
}

function rows(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('平台字典返回格式异常')
  return value
}

function query(table: WebDictionaryTable, filters: Record<string, string>) {
  return '/rest/v1/' + table + '?' + Object.entries(filters)
    .map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(value)).join('&')
}

export function parseWebDictionary(value: unknown): WebDictionaryOption[] {
  const seen = new Set<string>()
  return rows(value).flatMap(item => {
    const row = record(item)
    const id = scalar(row?.value)
    const name = scalar(row?.label) || scalar(row?.name)
    if (!row || !id || !name) throw new Error('平台字典项不完整，请重试')
    if (seen.has(id)) return []
    seen.add(id)
    const tagType = scalar(row.tag_type ?? row.tagType)
    const color = scalar(row.color)
    return [{ id, name, ...(tagType ? { tagType } : {}), ...(color ? { color } : {}) }]
  })
}

export function readWebDictionaryPages(read: (offset: number, limit: number) => Promise<unknown>) {
  return readRecordPages(read, '平台字典')
}

export async function readWebDictionary(
  read: WebDictionaryRequest,
  code: string,
  options: { select?: string; historicalValue?: string } = {},
): Promise<WebDictionaryOption[]> {
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(code)) throw new Error('平台字典编码无效')
  const base = { select: options.select || optionColumns, [section + '.code']: 'eq.' + code }
  const historical = options.historicalValue
  if (historical !== undefined) {
    if (!historical.trim()) return []
    // This path looks up labels on existing records. It never populates choices.
    return parseWebDictionary(await read(query('sys_dictionary', {
      ...base, value: 'eq.' + historical, order: 'id.asc', limit: '1',
    }))).filter(entry => entry.id === historical.trim())
  }
  return parseWebDictionary(await readWebDictionaryPages((offset, limit) => read(query('sys_dictionary', {
    ...base, status: 'eq.1', [section + '.status']: 'eq.1',
    order: 'sort.asc,id.asc', limit: String(limit), offset: String(offset),
  }))))
}

export function readWebDictionaryTable(
  read: WebDictionaryRequest,
  table: WebDictionaryTable,
  select: string,
): Promise<unknown[]> {
  if (table !== 'sys_dict_type' && table !== 'sys_dictionary') throw new Error('平台字典表无效')
  return readWebDictionaryPages((offset, limit) => read(query(table, {
    select, status: 'eq.1', ...(table === 'sys_dict_type' ? { node_type: 'eq.dictionary' } : {}),
    order: 'sort.asc,id.asc', limit: String(limit), offset: String(offset),
  })))
}
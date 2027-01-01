/** Only use this for optional response fields. Required fields need their own validation. */
export function readText(value: unknown, limit: number) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function readRecord(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined
}

/** Only for optional nested fields. A missing required record must remain detectable. */
export function recordOrEmpty(value: unknown): Record<string, unknown> {
  return readRecord(value) ?? {}
}

function ownField(row: Record<string, unknown>, key: string) {
  return Object.prototype.hasOwnProperty.call(row, key) ? row[key] : undefined
}

/** RPCs may return camelCase while table reads use the original SQL column. */
export function readField(row: Record<string, unknown> | undefined, key: string) {
  if (!row) return
  const value = ownField(row, key)
  if (value != null) return value
  const alternate = key.includes('_')
    ? key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())
    : key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase())
  return alternate === key ? value : ownField(row, alternate)
}

export function readScalarText(value: unknown) {
  if (typeof value === 'string') return value.trim()
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
}

export function readFieldText(row: Record<string, unknown>, key: string) {
  return readScalarText(readField(row, key))
}

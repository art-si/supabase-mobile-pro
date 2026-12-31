// WeChat supplies query fields separately. Encode each key and value once
// so reserved characters in one value cannot create another parameter.
export function restoredPageUrl(
  aliases: Readonly<Record<string, string>>,
  path: string,
  query: Record<string, unknown> = {},
) {
  const route = path.replace(/^\//, '')
  if (!Object.prototype.hasOwnProperty.call(aliases, route)) return
  const fields: string[] = []
  for (const [key, value] of Object.entries(query)) {
    if (value == null) continue
    fields.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)))
  }
  return '/' + aliases[route] + (fields.length ? '?' + fields.join('&') : '')
}

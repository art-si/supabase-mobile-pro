const prefix = '/_AMapService/'
const sdkPaths = new Map([
  ['/v3/log/init', 'restapi.amap.com'],
  ['/v4/map/styles', 'webapi.amap.com']
])
const bodyLimit = 1024 * 1024
const commonHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin'
}

function requestOrigin(request: Request) {
  try {
    return new URL(request.headers.get('origin') || request.headers.get('referer') || '').origin
  } catch {
    return ''
  }
}

/** Allowlisted JS 2.0 base-map authentication/style relay. Directory POI and geocoding use Web Service separately. */
export function createAmapJsHandler(options: {
  key: string
  securityCode: string
  allowedOrigins: readonly string[]
  /** Enable only when an explicitly allowed WebView origin needs a separate HTTPS host. */
  allowCrossSite?: boolean
  reserve: () => boolean | Promise<boolean>
  fetcher?: typeof fetch
}) {
  if (Reflect.get(globalThis, 'document')) throw new Error('Map proxy is only available on a server')
  const key = options.key.trim()
  const code = options.securityCode.trim()
  const take = options.reserve
  const fetcher = options.fetcher || fetch

  return async (request: Request) => {
    const origin = requestOrigin(request)
    const permitted = !!origin && options.allowedOrigins.includes(origin)
    const crossSite = request.headers.get('sec-fetch-site') === 'cross-site'
    const crossOrigin = permitted && origin !== new URL(request.url).origin
    const headers = crossOrigin && options.allowCrossSite
      ? { ...commonHeaders, 'Access-Control-Allow-Origin': origin, 'Cross-Origin-Resource-Policy': 'cross-origin', Vary: 'Origin' }
      : commonHeaders
    const fail = (reason: string, status: number) => Response.json({ code: reason }, { status, headers })
    if (!permitted || (crossSite && !options.allowCrossSite)) return fail('MAP_ORIGIN_DENIED', 403)
    if (request.method !== 'GET') return fail('METHOD_NOT_ALLOWED', 405)
    const url = new URL(request.url)
    if (!url.pathname.startsWith(prefix)) return fail('MAP_ROUTE_DENIED', 404)
    const path = '/' + url.pathname.slice(prefix.length)
    if (!key || !code) return fail('MAP_NOT_CONFIGURED', 503)
    if (path === '/health' && !url.search) return new Response(null, { status: 204, headers })
    const upstreamHost = sdkPaths.get(path)
    if (!upstreamHost) return fail('MAP_ROUTE_DENIED', 404)
    const keys = url.searchParams.getAll('key')
    const callbacks = url.searchParams.getAll('callback')
    const callback = callbacks[0]
    if (url.search.length > 4096 || !keys.length || keys.length > 2 || keys.some(value => value !== key)
      || url.searchParams.has('jscode') || callbacks.length > 1
      || (callback && !/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(callback)))
      return fail('MAP_REQUEST_INVALID', 400)

    const upstream = new URL(path, 'https://' + upstreamHost)
    upstream.search = url.search
    upstream.searchParams.set('key', key)
    upstream.searchParams.set('jscode', code)
    try {
      if (!(await take())) return fail('MAP_TRY_LATER', 429)
      const reply = await fetcher(upstream, { redirect: 'error', signal: AbortSignal.timeout(8000) })
      if (!reply.ok || !reply.body) return fail('MAP_UNAVAILABLE', 502)
      const mime = (reply.headers.get('content-type') || '').split(';')[0].toLowerCase()
      if (!['application/json', 'application/javascript', 'text/javascript', 'text/plain', 'application/octet-stream'].includes(mime))
        return fail('MAP_UNAVAILABLE', 502)
      const reader = reply.body.getReader()
      const chunks: Uint8Array[] = []
      let total = 0
      try {
        while (true) {
          const part = await reader.read()
          if (part.done) break
          total += part.value.byteLength
          if (total > bodyLimit) {
            await reader.cancel()
            return fail('MAP_UNAVAILABLE', 502)
          }
          chunks.push(part.value)
        }
      } finally {
        reader.releaseLock()
      }
      const bytes = new Uint8Array(total)
      let offset = 0
      for (const part of chunks) {
        bytes.set(part, offset)
        offset += part.byteLength
      }
      if (new TextDecoder().decode(bytes).includes(code)) return fail('MAP_UNAVAILABLE', 502)
      return new Response(bytes, { headers: {
        ...headers,
        'Content-Type': callback ? 'application/javascript; charset=utf-8' : mime
      } })
    } catch {
      return fail('MAP_UNAVAILABLE', 502)
    }
  }
}

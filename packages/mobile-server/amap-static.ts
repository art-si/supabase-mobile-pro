export interface StaticMapPoint {
  longitude: number
  latitude: number
}

const png = [137, 80, 78, 71, 13, 10, 26, 10]
const maxBytes = 640 * 1024
const mimeOf = (bytes: Uint8Array) => png.every((byte, index) => bytes[index] === byte)
  ? 'image/png'
  : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg' : ''

async function imageBytes(response: Response) {
  const advertisedSize = Number(response.headers.get('content-length') || 0)
  if (!response.ok || !response.body || advertisedSize > maxBytes) {
    await response.body?.cancel()
    throw new Error('Map preview unavailable')
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const result = await reader.read()
    if (result.done) break
    total += result.value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new Error('Map preview unavailable')
    }
    chunks.push(result.value)
  }

  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/** A bounded AMap static preview. Never return the upstream URL (it contains the server key). */
export function createAmapStaticMap(options: { apiKey: string; fetcher?: typeof fetch }) {
  if (Reflect.get(globalThis, 'document')) throw new Error('Map preview is only available on a server')

  const fetcher = options.fetcher || fetch
  const key = options.apiKey.trim()
  return async (point: StaticMapPoint) => {
    if (!key || !Number.isFinite(point.longitude) || !Number.isFinite(point.latitude)
      || Math.abs(point.longitude) > 180 || Math.abs(point.latitude) > 90) {
      throw new Error('Invalid map preview request')
    }

    const location = point.longitude.toFixed(6) + ',' + point.latitude.toFixed(6)
    const url = new URL('https://restapi.amap.com/v3/staticmap')
    url.search = new URLSearchParams({
      location, key, zoom: '16', size: '640*420', scale: '1', markers: 'mid,0x176354,:' + location
    }).toString()

    try {
      const bytes = await imageBytes(await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(4500) }))
      const mime = mimeOf(bytes)
      if (!mime) throw new Error('Map preview unavailable')
      let binary = ''
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
      return 'data:' + mime + ';base64,' + btoa(binary)
    } catch {
      // A provider/network error can include the original URL and its credentials.
      throw new Error('Map preview unavailable')
    }
  }
}

/** AMap Web Service adapter for trusted backends. Keys are injected by the caller, never stored here. */
export type AmapPoint = { longitude: number; latitude: number }
export type AmapRow = Record<string, unknown>
type PoiSearch = { signal?: AbortSignal; keywords?: string; types?: string; pageSize?: number; page?: number; includeBusiness?: boolean }
type NearbySearch = PoiSearch & { radiusM: number; sortBy?: 'distance' | 'weight' }

const host = 'https://restapi.amap.com'
const isRow = (value: unknown): value is AmapRow =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const boundedInt = (value: number, low: number, high: number) => {
  if (!Number.isInteger(value) || value < low || value > high) throw new Error('Invalid AMap request')
  return String(value)
}
function location(point: AmapPoint) {
  const { longitude, latitude } = point
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) {
    throw new Error('Invalid AMap request')
  }
  return longitude.toFixed(6) + ',' + latitude.toFixed(6)
}
function searchParams(options: PoiSearch) {
  const keyword = options.keywords?.trim() || ''
  if (keyword.length > 80 || (options.types && !/^\d{6}(?:\|\d{6})*$/.test(options.types))) {
    throw new Error('Invalid AMap request')
  }
  return {
    ...(keyword ? { keywords: keyword } : {}),
    ...(options.types ? { types: options.types } : {}),
    ...(options.includeBusiness ? { show_fields: 'business' } : {}),
    page_size: boundedInt(options.pageSize ?? 10, 1, 25),
    ...(options.page === undefined ? {} : { page_num: boundedInt(options.page, 1, 8) })
  }
}

export function createAmapWebService(options: { apiKey: string; fetcher?: typeof fetch }) {
  if (typeof Reflect.get(globalThis, 'document') !== 'undefined') throw new Error('AMap Web Service is server-only')
  const apiKey = options.apiKey.trim(), fetcher = options.fetcher || fetch
  async function request(path: '/v3/geocode/regeo' | '/v5/place/around' | '/v5/place/text' | '/v5/place/polygon', query: Record<string, string>, outerSignal?: AbortSignal) {
    if (!apiKey) throw new Error('AMap Web Service not configured')
    const url = new URL(path, host)
    url.search = new URLSearchParams({ ...query, key: apiKey }).toString()
    try {
      const deadline = AbortSignal.timeout(4300)
      const signal = outerSignal ? AbortSignal.any([outerSignal, deadline]) : deadline
      const response = await fetcher(url, { signal, cache: 'no-store', redirect: 'error' })
      if (response.ok) {
        const data: unknown = await response.json()
        if (isRow(data) && data.status === '1') return data
      }
    } catch {
      // Do not propagate provider errors: original URLs may contain a key or precise location.
    }
    throw new Error('AMap Web Service unavailable')
  }
  function poisPage(data: AmapRow) {
    if (!Array.isArray(data.pois)) {
      if ((data.count === '0' || data.count === 0) && data.pois === undefined) return { rows: [], received: 0 }
      throw new Error('AMap Web Service returned invalid POIs')
    }
    return { rows: data.pois.filter(isRow), received: data.pois.length }
  }
  const nearbyPage = async (point: AmapPoint, options: NearbySearch) =>
    poisPage(await request('/v5/place/around', {
      ...searchParams(options), location: location(point), radius: boundedInt(options.radiusM, 0, 50000),
      sortrule: options.sortBy ?? 'distance'
    }, options.signal))

  return {
    configured: Boolean(apiKey),
    async reverseGeocode(point: AmapPoint, options: { radiusM?: number; includeLandmarks?: boolean } = {}) {
      const data = await request('/v3/geocode/regeo', {
        location: location(point),
        radius: boundedInt(options.radiusM ?? 200, 0, 3000),
        extensions: options.includeLandmarks ? 'all' : 'base'
      })
      return isRow(data.regeocode) ? data.regeocode : undefined
    },
    nearbyPage,
    async nearby(point: AmapPoint, options: NearbySearch) {
      return (await nearbyPage(point, options)).rows
    },
    async polygonPage(rectangle: readonly [AmapPoint, AmapPoint], options: PoiSearch) {
      const [northWest, southEast] = rectangle
      if (northWest.longitude >= southEast.longitude || northWest.latitude <= southEast.latitude ||
          !options.keywords?.trim() && !options.types) throw new Error('Invalid AMap request')
      return poisPage(await request('/v5/place/polygon', {
        ...searchParams(options), polygon: rectangle.map(location).join('|')
      }, options.signal))
    },
    async textSearch(options: PoiSearch) {
      if (!options.keywords?.trim() && !options.types) throw new Error('Invalid AMap request')
      return poisPage(await request('/v5/place/text', searchParams(options), options.signal)).rows
    }
  }
}

export type AmapWebService = ReturnType<typeof createAmapWebService>

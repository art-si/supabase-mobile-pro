const tileSize = 256
const maxLatitude = 85.05112878

/** Web Mercator coordinates in world pixels. Inputs are already in the provider's datum. */
export function project(longitude: number, latitude: number, zoom: number) {
  const scale = tileSize * 2 ** zoom
  const bounded = Math.min(maxLatitude, Math.max(-maxLatitude, latitude))
  const sinLat = Math.sin(bounded * Math.PI / 180)
  return {
    x: (longitude + 180) / 360 * scale,
    y: (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
  }
}

type Point = { longitude: number; latitude: number }

/** Fit the actual nodes. Never interpolate a travelled path between them. */
export function pointMapFrame(points: Point[], width: number, height: number) {
  const empty = { markers: [], tiles: [] }
  if (!points.length || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return empty
  if (points.some(p => !Number.isFinite(p.longitude) || !Number.isFinite(p.latitude) ||
    Math.abs(p.longitude) > 180 || Math.abs(p.latitude) > maxLatitude)) return empty

  // Leave room for the page and card insets around the clipped, window-wide stage.
  const pixels = points.map(p => project(p.longitude, p.latitude, 15))
  const xs = pixels.map(p => p.x)
  const ys = pixels.map(p => p.y)
  const west = Math.min(...xs), east = Math.max(...xs)
  const north = Math.min(...ys), south = Math.max(...ys)
  let zoom = 15
  let divisor = 1
  while (zoom > 1 && ((east - west) / divisor > Math.max(1, width - 136) || (south - north) / divisor > Math.max(1, height - 64))) {
    zoom--
    divisor *= 2
  }
  const left = Math.round((west + east) / (2 * divisor) - width / 2)
  const top = Math.round((north + south) / (2 * divisor) - height / 2)
  const markers = pixels.map((p, index) => ({
    id: String(index + 1),
    style: { left: `${Math.round(p.x / divisor - left) - 11}px`, top: `${Math.round(p.y / divisor - top) - 11}px` }
  }))
  const count = 2 ** zoom
  const tiles = []
  for (let x = Math.floor(left / tileSize); x < Math.ceil((left + width) / tileSize); x++) {
    const column = (x % count + count) % count
    for (let y = Math.max(0, Math.floor(top / tileSize)); y < Math.min(count, Math.ceil((top + height) / tileSize)); y++) {
      tiles.push({
        id: `${zoom}-${column}-${y}`,
        url: `https://webrd0${(column + y) % 4 + 1}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x=${column}&y=${y}&z=${zoom}`,
        style: { left: `${x * tileSize - left}px`, top: `${y * tileSize - top}px`, width: '256px', height: '256px' }
      })
    }
  }
  return { tiles, markers }
}

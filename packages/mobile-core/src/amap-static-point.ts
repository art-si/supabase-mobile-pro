// Native-size, north-up Web Mercator frame returned by Pro's createAmapStaticMap.
// The API centre is already GCJ-02. Do not convert the location a second time.
type Centre = { longitude: number; latitude: number }
export type MapFrame = { left: number; top: number; width: number; height: number }
export type MapTouch = { clientX: number; clientY: number }

export function staticMapSelection(center: Centre, frame: MapFrame, touch: MapTouch) {
  const { left, top, width, height } = frame
  const x = touch.clientX - left
  const y = touch.clientY - top
  if (![x, y, width, height, center.longitude, center.latitude].every(Number.isFinite) ||
      width <= 0 || height <= 0 || Math.abs(center.latitude) > 85.05112878 || Math.abs(center.longitude) > 180) return
  // aspectFit may add letterboxing. Ignore taps outside the actual image.
  const scale = Math.min(width / 640, height / 420)
  const dx = (x - width / 2) / scale
  const dy = (y - height / 2) / scale
  if (Math.abs(dx) > 320 || Math.abs(dy) > 210) return
  const world = 256 * 2 ** 16
  const rad = Math.PI / 180
  const northing = Math.asinh(Math.tan(center.latitude * rad)) - dy * 2 * Math.PI / world
  const longitude = center.longitude + dx * 360 / world
  const latitude = Math.atan(Math.sinh(northing)) / rad
  if (Math.abs(longitude) > 180 || Math.abs(latitude) > 85.05112878) return
  return { x, y, point: { longitude, latitude } }
}

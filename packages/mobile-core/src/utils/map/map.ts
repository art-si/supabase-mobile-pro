export class MapLoadTimeout extends Error {}

export type MapPoint = [number, number]
export interface MapLngLat { getLng(): number; getLat(): number }
export interface MobileMapInstance {
  on(name: string, callback: (event: { lnglat: MapLngLat }) => void): void
  setCenter(point: MapPoint): void
  setZoom(value: number): void
  getZoom(): number
  setPitch?(pitch: number, immediately?: boolean): void
  getPitch?(): number
  setStatus?(value: Record<string, boolean>): void
  containerToLngLat(pixel: unknown): MapLngLat
  lngLatToContainer(point: MapPoint): { getX(): number; getY(): number }
  setFitView(overlays?: unknown[], immediately?: boolean, avoid?: number[], maxZoom?: number): void
  add(value: unknown): void
  remove(value: unknown): void
  destroy(): void
  getCenter(): MapLngLat
  getBounds(): { getSouthWest(): MapLngLat; getNorthEast(): MapLngLat }
}
export interface MobileMapPolygon {
  on(name: string, callback: () => void): void
  setOptions(options: Record<string, unknown>): void
}
export interface MobileMapSdk {
  Map: new (element: string, options: Record<string, unknown>) => MobileMapInstance
  Pixel: new (x: number, y: number) => unknown
  Marker: new (options: Record<string, unknown>) => {
    setPosition(point: MapPoint): void
    on(name: string, callback: () => void): void
  }
  Polygon: new (options: Record<string, unknown>) => MobileMapPolygon
  Polyline: new (options: Record<string, unknown>) => unknown
}
export interface MapFence {
  id: string
  label: string
  paths: MapPoint[][][]
  point: MapPoint
  dashed?: boolean
}

/** An image marker keeps native keyboard activation and an explicit accessible name. */
export function createMapImagePin(imageUrl: string, label: string) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'mobile-map__image-pin'
  button.setAttribute('aria-label', label)
  const image = document.createElement('img')
  image.alt = ''
  image.draggable = false
  image.src = imageUrl
  button.append(image)
  return button
}

/** Shared with search suggestions; the white eye and rim stay legible over map tiles. */
export function createMapPin(title: string) {
  const element = document.createElement('span')
  element.className = 'mobile-map__pin'
  element.setAttribute('role', 'img')
  element.setAttribute('aria-label', title)
  element.innerHTML = '<svg viewBox="0 0 32 42" width="32" height="42" aria-hidden="true"><path d="M16 40S2 26 2 16a14 14 0 0 1 28 0C30 26 16 40 16 40Z" fill="currentColor" stroke="white" stroke-width="3"/><circle cx="16" cy="16" r="5" fill="white"/></svg>'
  return element
}

// #ifdef H5
/** The SDK's default drag puts the tip under the finger, even for a grab at
 * the top of the pin. Translate the projected tip by the same screen delta
 * as the captured pointer and use the current camera for the inverse. */
export function bindMapPinDrag(
  pin: HTMLElement, map: MobileMapInstance, sdk: MobileMapSdk, position: MapPoint,
  change: (dragging: boolean) => void, drop: (point: MapPoint | undefined) => void
) {
  let grip: { id: number; x: number; y: number; moved: boolean } | undefined
  const stop = (event: Event) => event.stopPropagation()
  const cancel = () => {
    const active = grip
    grip = undefined
    pin.style.transform = ''
    if (active && pin.hasPointerCapture(active.id)) pin.releasePointerCapture(active.id)
    if (active?.moved) change(false)
  }
  const move = (event: PointerEvent) => {
    if (!grip || grip.id !== event.pointerId) return
    event.stopPropagation()
    const x = event.clientX - grip.x, y = event.clientY - grip.y
    if (!grip.moved && Math.hypot(x, y) < 2) return
    if (!grip.moved) {
      grip.moved = true
      change(true)
    }
    pin.style.transform = `translate3d(${x}px,${y}px,0)`
    return { x, y }
  }
  pin.addEventListener('pointerdown', event => {
    event.stopPropagation()
    if (grip || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    pin.setPointerCapture(event.pointerId)
    grip = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
  })
  pin.addEventListener('pointermove', move)
  pin.addEventListener('pointerup', event => {
    if (grip?.id !== event.pointerId) return
    const delta = move(event)
    cancel()
    if (!delta) return
    let point: MapPoint | undefined
    try {
      const start = map.lngLatToContainer(position)
      const target = map.containerToLngLat(new sdk.Pixel(start.getX() + delta.x, start.getY() + delta.y))
      if (target) point = [target.getLng(), target.getLat()]
    } catch {
      // A surface can detach between pointer capture and release.
    }
    drop(point)
  })
  const interrupted = (event: PointerEvent) => { if (grip?.id === event.pointerId) cancel() }
  pin.addEventListener('pointercancel', interrupted)
  pin.addEventListener('lostpointercapture', interrupted)
  for (const name of ['mousedown', 'touchstart', 'click', 'dblclick']) pin.addEventListener(name, stop)
  return cancel
}
// #endif

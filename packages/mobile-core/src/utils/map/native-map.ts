export type NativeMapLocation = { longitude: number; latitude: number }
export type NativeMapRegion = { southwest: NativeMapLocation; northeast: NativeMapLocation }
export type NativeMapProvider = 'tencent' | 'amap'
export const configuredNativeMapProvider = 'tencent' as NativeMapProvider

/** Bound the visible frame, excluding the part of a tilted SDK surface
 * that extends above and below the viewport. Reject partial or wrapped reads. */
export async function visibleMapRegion(width: number, height: number,
  fromScreen: (point: { x: number; y: number }) => Promise<NativeMapLocation | undefined>): Promise<NativeMapRegion | undefined> {
  if (![width, height].every(n => Number.isFinite(n) && n > 0)) return
  const corners = await Promise.all([
    fromScreen({ x: 0, y: 0 }), fromScreen({ x: width, y: 0 }),
    fromScreen({ x: 0, y: height }), fromScreen({ x: width, y: height })
  ])
  let west = 180, east = -180, south = 90, north = -90
  for (const point of corners) {
    if (!point || !Number.isFinite(point.longitude) || !Number.isFinite(point.latitude)
        || Math.abs(point.longitude) > 180 || Math.abs(point.latitude) > 90) return
    west = Math.min(west, point.longitude)
    east = Math.max(east, point.longitude)
    south = Math.min(south, point.latitude)
    north = Math.max(north, point.latitude)
  }
  if (east <= west || north <= south || east - west > 180) return
  return { southwest: { longitude: west, latitude: south }, northeast: { longitude: east, latitude: north } }
}

/** Match the horizontal span of a flat, north-up web overview. The native
 * SDK can use a different number of logical pixels per tile at the same zoom.
 * Only supply a settled viewport at the requested scale. */
export function nativeOverviewZoom(width: number, zoom: number, west: number, east: number) {
  const span = east - west
  if (![width, zoom, west, east].every(Number.isFinite) ||
      width <= 0 || zoom < 3 || zoom > 20 || west < -180 || east > 180 || span <= 0) return zoom
  const target = width * 360 / (256 * 2 ** zoom)
  const adjustment = Math.log2(span / target)
  // Ignore rounding noise and implausible bounds during surface creation.
  if (Math.abs(adjustment) < .02 || Math.abs(adjustment) > 1) return zoom
  return Math.max(3, Math.min(20, zoom + adjustment))
}

export type NativeMapEvent = {
  type?: string
  causedBy?: string | null
  markerId?: number
  detail?: Partial<NativeMapLocation> & {
    type?: string
    causedBy?: string | null
    scale?: number
    markerId?: number
    centerLocation?: NativeMapLocation
    region?: NativeMapRegion
  }
}

/** AMap reports the cause at the end of a camera change. Keep both phases
 * together without treating unpaired or programmatic ends as gestures. */
export function createNativeMapRegionEvents(provider: NativeMapProvider, emit: (event: NativeMapEvent) => void) {
  let unclassifiedBegin = false
  function reset() { unclassifiedBegin = false }
  function handle(event: NativeMapEvent) {
    const phase = event.detail?.type ?? event.type
    const cause = event.causedBy ?? event.detail?.causedBy
    if (provider === 'amap' && phase === 'begin') {
      unclassifiedBegin = !cause
      if (unclassifiedBegin) return
    }
    if (provider === 'amap' && phase === 'end') {
      if (unclassifiedBegin && (cause === 'drag' || cause === 'scale' || cause === 'gesture')) {
        emit({ type: 'begin', causedBy: cause, detail: { type: 'begin', causedBy: cause } })
      }
      reset()
    }
    emit(event)
  }
  return { handle, reset }
}

// #ifdef APP-ANDROID
/** AMap cancels an animated recenter when another camera instruction arrives.
 * Let the provider finish moving, then apply only the last requested pitch.
 * A no-op move may not emit an end event, so bound the wait in that case. */
export function createNativeMapPitch(apply: (tilted: boolean) => void) {
  let moving = false
  let pending: boolean | undefined
  const deadline = createNativeMapLoadDeadline(finish, 1000)
  function begin() {
    moving = true
    deadline.start()
  }
  function reset() {
    deadline.cancel()
    moving = false
    pending = undefined
  }
  function finish() {
    if (!moving) return
    const tilted = pending
    reset()
    if (tilted !== undefined) apply(tilted)
  }
  function request(tilted: boolean) {
    if (moving) pending = tilted
    else apply(tilted)
  }
  return { begin, finish, request, reset }
}
// #endif

/** Bound initialization or camera movement, including a callback already queued before cancellation. */
export function createNativeMapLoadDeadline(onTimeout: () => void, milliseconds = 15000) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  function cancel() {
    generation++
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }
  function start() {
    cancel()
    const current = generation
    timer = setTimeout(() => {
      if (current !== generation) return
      timer = undefined
      generation++
      onTimeout()
    }, milliseconds)
  }
  return { start, cancel }
}

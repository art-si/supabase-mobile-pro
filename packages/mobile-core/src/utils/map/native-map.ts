export type NativeMapLocation = { longitude: number; latitude: number }
export type NativeMapRegion = { southwest: NativeMapLocation; northeast: NativeMapLocation }
export type NativeMapProvider = 'tencent' | 'amap'
export const configuredNativeMapProvider = 'tencent' as NativeMapProvider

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

/** Bound initialization, including a callback already queued before cancellation. */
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

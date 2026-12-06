export type NativeMapLocation = { longitude: number; latitude: number }
export type NativeMapRegion = { southwest: NativeMapLocation; northeast: NativeMapLocation }
export type NativeMapProvider = 'tencent' | 'amap'
export const configuredNativeMapProvider = 'tencent' as NativeMapProvider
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

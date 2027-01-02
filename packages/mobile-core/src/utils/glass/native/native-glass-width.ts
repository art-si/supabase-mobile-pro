// #ifdef APP && VUE3-VAPOR
import { observeCardCanvas as observeBounds, type GlassParent } from './native-glass-surface'
import { createFrameScheduler } from '../../layout/frame-scheduler'

type NativeTrack = GlassParent & { getBoundingClientRect(): { width: number; height: number } }

/** A Vapor control can mount before its rail has a non-zero layout. */
export function createGlassWidthObserver(id: string, apply: (width: number) => void) {
  let disconnect: (() => void) | undefined
  let remaining = 0
  let active = false
  const frame = createFrameScheduler(measure)

  function measure() {
    if (!active) return
    const host = uni as unknown as { getElementById?(id: string): NativeTrack | null }
    try {
      const track = id && host.getElementById?.(id)
      if (track) {
        const bounds = track.getBoundingClientRect()
        disconnect ??= observeBounds(track, bounds, measure)
        if (Number.isFinite(bounds.width) && bounds.width > 0) {
          apply(bounds.width)
          return
        }
      }
    } catch { /* A closing page can detach its view during layout. */ }
    if (remaining-- > 0) frame.schedule()
  }

  function refresh() {
    active = true
    remaining = 3
    measure()
    // Confirm even a positive width on the next frame, after parent layout.
    frame.schedule()
  }

  function stop() {
    active = false
    frame.cancel()
    disconnect?.()
    disconnect = undefined
  }
  return { refresh, stop }
}
// #endif

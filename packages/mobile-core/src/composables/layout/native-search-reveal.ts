import { computed, onScopeDispose, ref, watch } from 'vue'
import { bindGlass } from '../../utils/glass/render/glass-binding'
import { createFrameScheduler } from '../../utils/layout/frame-scheduler'
import { stepSpring } from '../../utils/glass/models/glass-switch-model'
import { bezierEase } from '../../utils/glass/native/native-glass-wave'
import { searchOpening, searchRevealLimitMs } from '../../utils/forms/search-reveal-motion'

// web-glass-search.ts / searchDroplets.advanceHeight. The painted H5 search
// uses this spring, not the 220 ms CSS fallback for an unpainted surface.
const { omega, zeta } = searchOpening
const contract = bezierEase(.22, 1, .36, 1)

type List = { count: number; estimate: number; limit: number; compact: boolean }
type Bounds = { top: number; bottom: number }
function bounds(id: string) {
  const host = uni as typeof uni & {
    getElementById?(id: string): { getBoundingClientRect(): Bounds } | null
  }
  return host.getElementById?.(id)?.getBoundingClientRect()
}

// The native list is clipped by its own viewport. Never stretch its text or
// keep a selectable result alive after a change of query.
export function useNativeSearchReveal(
  enabled: () => boolean, layout: () => List | undefined, id: () => string
) {
  const height = ref(0)
  const moving = ref(false)
  const leaving = ref(false)
  const body = { x: 0, v: 0 }
  let previous = 0, from = 0, rest = 0, offset = 0, goal = 0, extent = 0
  let revealDeadline = 0
  let pending: List | undefined
  let resuming = false
  let attempts = 0
  const frames = createFrameScheduler(draw)
  function measure(list: List) {
    const field = bounds(id() + '-control')
    const viewport = bounds(id())
    const first = bounds(id() + '-0')
    const last = list.count === 1 ? first : bounds(id() + '-' + (list.count - 1))
    const rows = first && last ? last.bottom - first.top : 0
    const ready = !!field && field.bottom > field.top && !!viewport && viewport.top >= field.bottom - 1
    // Vapor may defer the scroll-view's children by a frame. Never measure
    // the animated viewport itself as the final content height.
    const measured = rows >= 44 * list.count
    if ((!ready || !measured) && ++attempts < 3) return false
    rest = ready ? Math.round(field.bottom - field.top) : 48
    offset = ready ? Math.max(0, Math.round(viewport.top - field.bottom)) : list.compact ? 4 : 0
    extent = Math.min(list.limit, measured ? rows : list.estimate)
    // Inline native rows use margins instead of H5's 4px/6px list padding.
    goal = Math.ceil(rest + offset + extent + (list.compact ? 6 : 0))
    body.x = rest + (from > 0 ? offset + from : 0)
    return true
  }

  function draw() {
    const now = Date.now()
    if (leaving.value) {
      const progress = contract((now - previous) / 200)
      height.value = from * (1 - progress)
      moving.value = leaving.value = progress < 1
    } else {
      if (pending && !measure(pending)) {
        frames.schedule()
        return
      }
      pending = undefined
      const dt = Math.min(1 / 30, Math.max(0, (now - previous) / 1000))
      previous = now
      const before = body.x
      // Like the H5 lens, expose the last painted extent until the spring
      // settles. Resizing a settled, open list does not replay its entrance.
      const settled = now >= revealDeadline || (!resuming && Math.abs(body.v) <= .5 && before > rest + .5)
      resuming = false
      moving.value = !settled && stepSpring(body, goal, omega, zeta, dt) &&
        !(Math.abs(body.x - goal) < .0005 * goal && Math.abs(body.v) < .005 * goal)
      height.value = moving.value ? Math.max(0, Math.min(extent, before - rest - offset)) : extent
      if (!moving.value) body.v = 0
    }
    if (moving.value) frames.schedule()
  }
  watch(() => enabled() ? layout() : null, next => {
    frames.cancel()
    from = height.value
    attempts = 0
    pending = next || undefined
    resuming = leaving.value
    if (next === null || (!next && !from) || bindGlass(id(), id() + '-light', false) === 0) {
      moving.value = leaving.value = false
      height.value = next ? Math.min(next.estimate, next.limit) : 0
      body.v = 0
      return
    }
    if (!next) body.v = 0
    leaving.value = !next
    moving.value = true
    previous = Date.now()
    revealDeadline = previous + searchRevealLimitMs
    frames.schedule()
  }, { immediate:true })
  onScopeDispose(frames.cancel)
  const clip = computed(() => moving.value ? {
    height: Math.max(0.1, height.value) + 'px',
    opacity: leaving.value ? .55 + .45 * height.value / from : Number(height.value > 0)
  } : {})

  function canSelect(index: number) {
    if (index < 0 || leaving.value) return false
    if (!moving.value) return true
    if (!height.value) return false
    const view = bounds(id()), row = bounds(id() + '-' + index)
    return !!view && !!row && row.bottom > row.top && row.bottom > view.top &&
      row.top < Math.min(view.bottom, view.top + height.value)
  }
  return { leaving, clip, canSelect }
}

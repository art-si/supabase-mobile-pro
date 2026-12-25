import { computed, onScopeDispose, ref, watch } from 'vue'
import { bindGlass } from './glass-binding'
import { createFrameScheduler } from './frame-scheduler'

// The native list is clipped by its own viewport. Never stretch its text or
// keep a selectable result alive after a change of query.
export function useNativeSearchReveal(
  enabled: () => boolean, extent: () => number, id: () => string
) {
  const height = ref(0)
  const moving = ref(false)
  let start = 0, from = 0, to = 0
  const frames = createFrameScheduler(draw)
  function draw() {
    const t = Math.min(1, Math.max(0, (Date.now() - start) / 220))
    const progress = 1 - (1 - t) ** 4
    height.value = from + (to - from) * progress
    moving.value = t < 1
    if (moving.value) frames.schedule()
  }
  watch(() => enabled() ? extent() : 0, next => {
    frames.cancel()
    from = height.value
    to = next
    if (!enabled() || from === to || bindGlass(id(), id() + '-light', false) === 0) {
      moving.value = false
      height.value = to
      return
    }
    start = Date.now()
    draw()
  }, { immediate:true })
  onScopeDispose(frames.cancel)
  const leaving = computed(() => moving.value && !extent() && height.value > 0)
  const clip = computed(() => moving.value ? {
    height: Math.max(0.1, height.value) + 'px',
    opacity: 0.65 + 0.35 * Math.min(1, height.value / Math.max(1, from, to))
  } : {})
  return { leaving, clip }
}

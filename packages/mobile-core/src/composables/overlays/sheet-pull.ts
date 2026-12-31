import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { advance, clamp, spring } from '../../utils/glass/render/glass-physics'

type Touch = { touches: ArrayLike<{ clientX: number; clientY: number }> }

// Track just the title strip. A list or form inside the sheet owns its scroll.
export function useSheetPull(enabled: () => boolean, dismiss: () => void, reduced = () => false) {
  const offset = ref(0)
  const y = spring(0)
  let vertical = false, startX = 0, startY = 0
  let tracking = false, origin = 0, last = 0, sampled = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  function reset() {
    clearTimeout(timer)
    tracking = false
    y.velocity = y.value = offset.value = 0
  }
  function start(event: Touch) {
    if (!enabled() || event.touches.length !== 1) return
    clearTimeout(timer)
    tracking = true
    vertical = false
    startX = event.touches[0].clientX
    startY = event.touches[0].clientY
    last = offset.value
    y.velocity = 0
    origin = startY - last
    sampled = Date.now()
  }
  function move(event: Touch) {
    if (!tracking) return
    if (event.touches.length !== 1) return cancel()
    // A custom title can contain tabs. Leave taps and horizontal intent alone.
    if (!vertical) {
      const dx = Math.abs(event.touches[0].clientX - startX)
      const dy = event.touches[0].clientY - startY
      if (Math.max(dx, Math.abs(dy)) < 6) return
      if (dy <= dx) return cancel()
      vertical = true
    }
    const now = Date.now()
    const distance = Math.max(0, event.touches[0].clientY - origin)
    const next = distance < 120 ? distance : 120 + 60 * Math.tanh((distance - 120) / 90)
    if (now > sampled) y.velocity = clamp(1000 * (next - last) / (now - sampled), -1100, 1100)
    sampled = now
    last = offset.value = y.value = next
  }
  function cancel() {
    if (!tracking) return
    tracking = false
    // #ifdef H5
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return reset()
    // #endif
    if (!y.value || reduced()) return reset()
    let time = Date.now()
    const settle = () => {
      const now = Date.now()
      const moving = advance(y, 0, 311, .72, clamp((now - time) / 1000, .001, .05))
      offset.value = Math.max(0, y.value)
      time = now
      if (moving && y.value > .2) timer = setTimeout(settle, 16)
      else reset()
    }
    timer = setTimeout(settle, 16)
  }
  function end() {
    if (!tracking) return
    if (Date.now() - sampled > 80) y.velocity = 0
    if (enabled() && y.value > 24 && y.value + .09 * y.velocity > 94) {
      dismiss()
      reset()
    } else cancel()
  }
  watch(enabled, ok => { if (!ok) reset() })
  onBeforeUnmount(reset)
  const transform = computed(() => offset.value > 0
    ? ';transition-duration:0ms;transform:translateY(' + offset.value + 'px);' : '')
  const shade = computed(() => offset.value > 0 ? { opacity: 1 - offset.value / 230, transitionDuration: '0ms' } : {})
  return { start, move, end, cancel, transform, shade }
}

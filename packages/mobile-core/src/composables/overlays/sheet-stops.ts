import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { advance, clamp, spring } from '../../utils/glass/render/glass-physics'

type GripEvent = { touches: ArrayLike<{ clientY: number }> }

// Round up so the last row always fits. Leave room above the handle on
// short menus and use the expanded stop for nearly full-height content.
export function fittedSheetStop(height: number, required: number) {
  if (!(height > 0 && required > 0)) return .75
  const percent = Math.ceil(required * 100 / height)
  if (percent >= 86) return .9
  return Math.max(.2, percent / 100)
}

// Snap points are viewport fractions in the Vue kit. Preserve that contract
// in the native renderer without tying list scrolling to the resize gesture.
export function useSheetStops(
  visible: () => boolean, stops: () => readonly number[] | undefined,
  current: () => number | undefined, update: (value: number) => void,
  dismiss: () => void, initial: () => number = () => .6, motion: () => boolean = () => false,
  viewport: (windowHeight: number) => number = height => height,
) {
  const points = computed(() => {
    const list = [...new Set((stops() ?? [.3, .6, .9]).filter(n => n > 0 && n <= 1))]
    return list.length ? list.sort((a, b) => a - b) : [.6]
  })
  const local = ref(initial())
  const selected = computed(() => {
    const value = current() ?? local.value
    const available = points.value
    if (available.includes(value)) return value
    return available.reduce((best, stop) =>
      Math.abs(stop - value) <= Math.abs(best - value) ? stop : best)
  })
  function select(value: number) {
    local.value = value
    update(value)
  }
  const drag = ref(0)
  let start = 0, height = 0, origin = 0, travel = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    clearTimeout(timer)
    drag.value = 0
    height = 0
  }
  onBeforeUnmount(cancel)
  // Same 340 ms response as sheetPhysics.ios in @ui-sdk/core. Only
  // the native grip drives this spring. GlassSheet runs its own on H5.
  function settle(from: number, to: number) {
    select(to)
    if (!motion() || from === to) return
    const position = spring(from)
    let time = Date.now()
    const frame = () => {
      const now = Date.now()
      const active = advance(position, to, (2 * Math.PI / .34) ** 2, 1, clamp((now - time) / 1000, .001, .05))
      time = now
      drag.value = active ? position.value : 0
      if (active) timer = setTimeout(frame, 16)
    }
    frame()
  }

  watch(visible, open => {
    cancel()
    if (open) local.value = initial()
  })
  function begin(event: GripEvent) {
    if (event.touches.length !== 1) return cancel()
    travel = 0
    start = event.touches[0].clientY
    height = viewport(uni.getWindowInfo().windowHeight)
    clearTimeout(timer)
    origin = drag.value || selected.value
  }
  function move(event: GripEvent) {
    if (!height || event.touches.length !== 1) return cancel()
    const delta = start - event.touches[0].clientY
    travel = Math.max(travel, Math.abs(delta))
    const value = origin + delta / height
    drag.value = Math.max(.12, Math.min(points.value[points.value.length - 1], value))
  }
  function next() {
    settle(origin, points.value[(points.value.indexOf(selected.value) + 1) % points.value.length])
  }
  function finish() {
    if (!height) return
    const value = drag.value || origin
    const tap = travel < 8
    cancel()
    if (tap) return next()
    if (value < points.value[0] * .68) return dismiss()
    settle(value, points.value.reduce((a, b) => Math.abs(b - value) < Math.abs(a - value) ? b : a))
  }
  return { points, selected, select, drag, begin, move, finish, cancel }
}

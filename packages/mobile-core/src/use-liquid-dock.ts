import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createFrameScheduler } from './frame-scheduler'
import { clamp, createLens, releaseTab, rubberBand, travelScale } from './glass-physics'
// #ifdef APP-ANDROID && VUE3-VAPOR
import { bindGlass } from './glass-binding'
// #endif
// #ifdef H5
import { mountGlassFilter } from './glass-filter'
// #endif

let sequence = 0
let handoff: { to: string; position: number; speed: number; at: number } | undefined

interface Dock {
  fluid: boolean | 'travel'
  isAction: (index: number) => boolean
  active: () => number
  key: () => string
  count: () => number
  enabled: () => boolean
  covered: () => boolean
  glass: () => boolean
  width: () => number
  height: () => number
  select: (index: number) => void
}

type Point = { clientX: number; clientY: number }
type Contact = { touches: ArrayLike<Point>; changedTouches: ArrayLike<Point> }

export function useLiquidDock(dock: Dock) {
  const id = 'mobile-lens-' + ++sequence
  const barId = id + '-rail'
  const reduced = ref(false)
  const clear = ref(false)
  const measured = ref({ width: 0, height: 0, left: 0 })
  const width = computed(() => measured.value.width || dock.width())
  const height = computed(() => measured.value.height || dock.height())
  const cell = computed(() => (width.value - 10) / Math.max(1, dock.count()))
  const optical = computed(() => dock.glass() && !clear.value)
  // Limit refraction to interaction. A persistent Android RenderEffect on
  // the fixed rail can retain a stale frame while a Teleport is presented.
  const interacting = ref(false)
  const refracting = computed(() => optical.value && interacting.value && !reduced.value && !dock.covered())
  const state = createLens(dock.active())
  const position = ref(dock.active()), lift = ref(0), stretch = ref(0)
  const preview = ref(-1)
  const geometry = computed(() => {
    const x = position.value * cell.value
    const w = cell.value, h = height.value - 10
    if (dock.fluid === 'travel' && optical.value) {
      return { x, w, h, ...travelScale(w, h, lift.value, stretch.value) }
    }
    const sx = (1 + 10 * lift.value / w) * (1 + stretch.value)
    const sy = (1 + 7 * lift.value / h) * (1 - stretch.value * 1.4)
    return { x, w, h, sx, sy }
  })
  const style = computed(() => {
    const { x, w, h, sx, sy } = geometry.value
    return {
      width: w + 'px', height: h + 'px',
      transform: 'translateX(' + x + 'px) scaleX(' + sx + ') scaleY(' + sy + ')'
    }
  })
  let down = false, dragging = false, target = dock.active()
  let startX = 0, startY = 0, previous = 0, speed = 0, sampled = 0
  let ignoreUntil = 0, lastFrame = 0
  const frame = createFrameScheduler(render)
  let dispose = () => {}
  function render() {
    if (reduced.value || !dock.enabled()) return
    const now = Date.now()
    const dt = clamp((now - lastFrame) / 1000, .001, .05)
    lastFrame = now
    const moving = state.step(target, down, dt)
    position.value = state.x.value
    lift.value = state.lift.value
    stretch.value = clamp(state.jelly.value, -.12, .2)
    interacting.value = down || Math.abs(target - position.value) > .01 || Math.abs(state.x.velocity) > .1 || lift.value > .03
    if (moving) frame.schedule()
  }
  function move(value: number) {
    target = value
    if (reduced.value || !dock.enabled()) {
      interacting.value = false
      position.value = state.x.value = target
      state.x.velocity = lift.value = stretch.value = 0
      state.lift.value = state.lift.velocity = state.jelly.value = state.jelly.velocity = 0
      return
    }
    if (down || Math.abs(target - position.value) > .01) interacting.value = true
    if (!frame.pending) lastFrame = Date.now()
    frame.schedule()
  }
  function cancel() {
    if (dragging) ignoreUntil = Date.now() + 350
    preview.value = -1
    down = dragging = false
    move(dock.active())
  }
  function at(p: Point) {
    const left = measured.value.width ? measured.value.left : (uni.getWindowInfo().windowWidth - width.value) / 2
    return (p.clientX - left - 5) / cell.value - .5
  }
  function start(p: Point) {
    if (!dock.enabled()) return
    ignoreUntil = speed = 0
    startX = p.clientX
    startY = p.clientY
    sampled = Date.now()
    previous = at(p)
    down = true
    dragging = false
    preview.value = clamp(Math.round(previous), 0, dock.count() - 1)
    if (dock.isAction(preview.value)) {
      down = false
      preview.value = -1
      return
    }
    move(preview.value)
  }
  function track(p: Point) {
    if (!down) return
    const dx = Math.abs(p.clientX - startX), dy = Math.abs(p.clientY - startY)
    if (!dragging && dy > 8 && dy > dx) {
      ignoreUntil = Date.now() + 350
      cancel()
      return
    }
    if (!dragging && dx < 5) return
    dragging = true
    const now = Date.now(), raw = at(p)
    const elapsed = now - sampled
    if (elapsed > 0) speed = .35 * speed + .65 * (raw - previous) * 1000 / elapsed
    previous = raw
    sampled = now
    const index = releaseTab(raw, 0, dock.count() - 1)
    preview.value = dock.isAction(index) ? -1 : index
    move(rubberBand(raw, dock.count() - 1))
  }
  function end(p?: Point) {
    if (!down) return
    if (!dragging && p) track(p)
    if (!down) return
    const velocity = Date.now() - sampled > 80 ? 0 : clamp(speed, -8, 8)
    const dest = releaseTab(p ? at(p) : previous, velocity, dock.count() - 1)
    const commit = dragging
    down = dragging = false
    preview.value = -1
    if (!commit) {
      move(dock.active())
      return
    }
    ignoreUntil = Date.now() + 350
    // A command in the middle of the rail is tap-only, never a drag target.
    if (dock.isAction(dest)) { move(dock.active()); return }
    state.x.velocity = velocity
    move(dest)
    dock.select(dest)
    // Routing can be blocked by the host (privacy gate or an open page).
    if (dest !== dock.active()) move(dock.active())
  }
  function touchStart(e: Contact) {
    if (e.touches.length === 1) start(e.touches[0])
    else if (down) cancel()
  }
  function touchMove(e: Contact) {
    if (e.touches.length === 1) track(e.touches[0])
  }
  function touchEnd(e: Contact) { end(e.changedTouches?.[0]) }

  function remember(to: string) {
    if (dock.enabled()) handoff = { to, position: state.x.value, speed: state.x.velocity, at: Date.now() }
  }
  watch(dock.active, value => { if (!down) move(value) })
  watch(dock.enabled, cancel)
  watch(reduced, value => { if (value) cancel() })
  onMounted(() => {
    if (!dock.fluid) return
    if (dock.enabled() && handoff?.to === dock.key() && Date.now() - handoff.at < 900) {
      position.value = state.x.value = handoff.position
      state.x.velocity = handoff.speed
      handoff = undefined
      move(dock.active())
    }
    // #ifdef APP-ANDROID && VUE3-VAPOR
    let timer: ReturnType<typeof setTimeout>
    const stopNative = watch([dock.enabled, refracting], ([enabled, glass]) => {
      clearTimeout(timer)
      if (!enabled) return
      let attempts = 0
      const bind = () => {
        const mode = bindGlass(barId, id, glass)
        if (mode === -1 && ++attempts < 10) timer = setTimeout(bind, 75)
        reduced.value = mode === 0
      }
      timer = setTimeout(bind, glass ? 0 : 12)
    }, { immediate: true })
    dispose = () => { stopNative(); clearTimeout(timer) }
    // #endif
    // #ifdef H5
    const bar = document.getElementById(barId)
    if (!bar) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const transparency = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)')
    const prefs = () => { reduced.value = motion.matches; clear.value = transparency.matches }
    prefs()
    motion.addEventListener('change', prefs)
    transparency.addEventListener('change', prefs)
    const measure = () => {
      const { width, height, left } = bar.getBoundingClientRect()
      measured.value = { width, height, left }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    measure()
    const stop = watch([cell, height, optical, dock.enabled], (_, __, cleanup) => {
      if (cell.value > 0 && height.value > 10 && optical.value && dock.enabled()) {
        // Keep small Chinese labels legible when the rim cuts through a glyph.
        const filter = mountGlassFilter(bar, id + '-warp', cell.value, height.value - 10, dock.fluid === 'travel' ? .32 : 1)
        if (!filter) return
        const sync = watch([geometry, refracting], ([{ x, sx, sy }, active]) =>
          filter.move(x, sx, sy, active && bar.dataset.glassHost !== 'dock'), { immediate: true })
        cleanup(() => { sync(); filter.remove() })
      }
    }, { immediate: true })
    const press = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button === 0) start(e) }
    const drag = (e: PointerEvent) => { if (e.pointerType === 'mouse') track(e) }
    const release = (e: PointerEvent) => { if (e.pointerType === 'mouse') end(e) }
    bar.addEventListener('pointerdown', press)
    window.addEventListener('pointermove', drag)
    window.addEventListener('pointerup', release)
    window.addEventListener('blur', cancel)
    dispose = () => {
      stop()
      observer.disconnect()
      motion.removeEventListener('change', prefs)
      transparency.removeEventListener('change', prefs)
      bar.removeEventListener('pointerdown', press)
      window.removeEventListener('pointermove', drag)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('blur', cancel)
    }
    // #endif
  })
  onBeforeUnmount(() => {
    dispose()
    frame.cancel()
  })
  return { id, barId, style, preview: computed(() => reduced.value ? -1 : preview.value), optical, refracting, touchStart, touchMove, touchEnd, cancel, remember,
    suppressClick: () => down && dragging || Date.now() < ignoreUntil }
}

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
// #ifdef APP || H5
import { shallowRef } from 'vue'
import { createTabBarMotion, TAB_BAR, type TabBarFrame } from '../../../vendor/liquid-glass/glass-tab-bar-motion'
export { createTabBarMotion, TAB_BAR, type TabBarFrame }
// #endif
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
import { clamp, createLens, releaseTab, rubberBand, travelScale } from '../../../utils/glass/render/glass-physics'
// #ifdef APP-ANDROID && VUE3-VAPOR
import { nextTick } from 'vue'
import { bindGlass, paintGlassDock } from '../../../utils/glass/render/glass-binding'
// #endif
// #ifdef H5
import { mountGlassFilter } from '../../../utils/glass/render/glass-filter'
// #endif

let sequence = 0
let handoff: {
  to: string; position: number; speed: number; at: number
  // #ifdef APP && VUE3-VAPOR
  travel?: ReturnType<typeof createTabBarMotion>
  // #endif
} | undefined

interface Dock {
  fluid: boolean | 'travel'
  isAction: (index: number) => boolean
  active: () => number
  key: () => string
  count: () => number
  enabled: () => boolean
  covered: () => boolean
  glass: () => boolean
  dark?: () => boolean
  palette?: () => { page: number; track: number; label?: number }
  // #ifdef APP && VUE3-VAPOR
  hasLabel?: (index: number) => boolean
  viewport?: () => number
  railOffset?: () => number
  // #endif
  width: () => number
  height: () => number
  select: (index: number) => void
}

type Point = { clientX: number; clientY: number }
type Contact = { touches: ArrayLike<Point>; changedTouches: ArrayLike<Point> }

// #ifdef APP && VUE3-VAPOR
declare const __MOBILE_PRO_QA_DOCK__: string | false
let qaSequence = 0

// Only the isolated render QA hosts receive a build identifier. Capture
// the JS clock at consumption, without retaining touch events or positions.
function dockInputTrace(build: string) {
  let down = 0, firstRaw = 0, lastRaw = 0, firstApplied = 0, lastApplied = 0, count = 0
  let submitted: number[] | undefined
  return {
    start(time: number) {
      down = time
      submitted = [0, 0, 0]
      firstRaw = lastRaw = firstApplied = lastApplied = count = 0
    },
    // Only the Android foreground shader and the Harmony texture renderer
    // may report here. A vector fallback can move without refracting ink.
    submitted() {
      const phase = !down ? 2 : firstApplied ? 1 : 0
      if (submitted && !submitted[phase]) submitted[phase] = Date.now()
    },
    raw() {
      if (!down) return
      lastRaw = Date.now()
      if (!count++) firstRaw = lastRaw
    },
    applied(time: number) {
      if (!down) return
      if (!firstApplied) firstApplied = time
      lastApplied = time
    },
    finish(cancelled: boolean, up = Date.now()) {
      if (!down) return
      const line = ['PRO_DOCK_QA_V2', build, ++qaSequence, down, firstRaw, lastRaw,
        firstApplied, lastApplied, up, count, Number(cancelled)]
      const frames = submitted!
      down = 0
      // The spring can continue after UP. A second touch gets its own
      // array so it cannot supply a missing frame from this interaction.
      setTimeout(() => {
        if (submitted === frames) submitted = undefined
        console.info([...line, ...frames].join(' '))
      }, 450)
    }
  }
}
// #endif

export function useLiquidDock(dock: Dock) {
  const id = 'mobile-lens-' + ++sequence
  const barId = id + '-rail'
  // #ifdef APP && VUE3-VAPOR
  const inkId = id + '-ink'
  const shader = ref(false)
  let inputPhase = 0
  const trace = typeof __MOBILE_PRO_QA_DOCK__ === 'string' ? dockInputTrace(__MOBILE_PRO_QA_DOCK__) : undefined
  // #endif
  const reduced = ref(false)
  const clear = ref(false)
  const measured = ref({ width: 0, height: 0, left: 0 })
  const width = computed(() => measured.value.width || dock.width())
  const height = computed(() => measured.value.height || dock.height())
  // GlassTabBar ROW_IN / PILL_OVER, measured from the outside of the rail.
  const rowInset = dock.fluid === 'travel' ? 8 : 5
  const pillOver = dock.fluid === 'travel' ? 4 : 0
  const cell = computed(() => (width.value - 2 * rowInset) / Math.max(1, dock.count()))
  const optical = computed(() => dock.glass() && !clear.value)
  // Limit refraction to interaction. A persistent Android RenderEffect on
  // the fixed rail can retain a stale frame while a Teleport is presented.
  const interacting = ref(false)
  const refracting = computed(() => optical.value && interacting.value && !reduced.value && !dock.covered())
  const state = createLens(dock.active())
  const position = ref(dock.active()), lift = ref(0), stretch = ref(0)
  const preview = ref(-1)
  // #ifdef APP || H5
  const journey = shallowRef<TabBarFrame>()
  let motion: ReturnType<typeof createTabBarMotion> | undefined
  const canLift = computed(() => dock.fluid === 'travel' && dock.enabled() && optical.value &&
    !reduced.value && !dock.covered() && cell.value > 0)
  function layout() {
    // The rail has a 1px border, then the same four-pixel inset as GlassTabBar.
    const w = cell.value
    return { w: width.value, h: height.value - 2,
      slots: Array.from({ length: dock.count() }, (_, i) => ({ x: rowInset + (i + .5) * w, w:w+2*pillOver, off: dock.isAction(i) })) }
  }
  const railTransform = computed(() => {
    // Android applies the rail and the refracted foreground in one UI callback.
    // Keep Vapor's transform unchanged while the shader owns the rail.
    // #ifdef APP-ANDROID && VUE3-VAPOR
    if (shader.value) return 'translateX(0px) translateY(0px) scaleX(1) scaleY(1)'
    // #endif
    const bar = journey.value?.bar
    if (!bar) return 'translateX(0px) translateY(0px) scaleX(1) scaleY(1)'
    return 'translateX(' + bar.x.toFixed(3) + 'px) translateY(' + bar.y.toFixed(3) +
      'px) scaleX(' + bar.sx.toFixed(5) + ') scaleY(' + bar.sy.toFixed(5) + ')'
  })
  // #endif
  const geometry = computed(() => {
    const x = position.value * cell.value
    const w = cell.value + 2*pillOver, h = height.value - (pillOver ? 8 : 10)
    // #ifdef APP || H5
    const lens = journey.value?.lens
    if (lens) return { x: lens.x - rowInset + pillOver - w / 2, w, h, sx: lens.w / w, sy: (h + lens.grow) * lens.sy / h }
    // #endif
    if (dock.fluid === 'travel' && optical.value) {
      return { x, w, h, ...travelScale(w, h, lift.value, stretch.value) }
    }
    const sx = (1 + 10 * lift.value / w) * (1 + stretch.value)
    const sy = (1 + 7 * lift.value / h) * (1 - stretch.value * 1.4)
    return { x, w, h, sx, sy }
  })
  const style = computed(() => {
    const { x, w, h, sx, sy } = geometry.value
    let transform = 'translateX(' + x + 'px) scaleX(' + sx + ') scaleY(' + sy + ')'
    // #ifdef H5
    // Drop an identity transform only once the spring is at rest. Keeping
    // the old composited pill can change its arc coverage after a gesture.
    // Fractional positions in the other slots still need the transform.
    if (dock.fluid === 'travel' && !journey.value && !interacting.value && x === 0 && sx === 1 && sy === 1)
      transform = 'none'
    // #endif
    return {
      // #ifdef APP && VUE3-VAPOR
      // Vapor positions absolute children inside the 1px rail border. The
      // spring, canvas and H5 all use coordinates from the outer rail edge.
      top: (height.value - h) / 2 - 1 + 'px',
      left: rowInset - pillOver - 1 + 'px',
      // #endif
      // #ifdef H5
      // Share the spring's centre in bar coordinates with the glass renderer.
      '--mobile-dock-center': String(rowInset - pillOver + x + w / 2),
      '--mobile-dock-width': String(w * sx), '--mobile-dock-height': String(h * sy),
      '--mobile-dock-up': String(journey.value?.up ?? clamp(lift.value,0,1)),
      '--mobile-dock-size': String(journey.value?.size ?? clamp(lift.value,0,1)),
      // #endif
      width: w + 'px', height: h + 'px',
      transform
    }
  })
  // #ifdef APP && VUE3-VAPOR
  // Match the WebGL canvas entering over the neutral selection. The
  // release spring clears later than it shrinks, especially on a short tap.
  const cover = computed(() => refracting.value ? Math.min(1, (journey.value?.up ?? 0) / .25) : 0)
  // Keep the selection at the current spring position under the lens. The
  // web host hides it at the same threshold as data-glass-moving.
  const restingStyle = computed(() => ({
    ...style.value,
    // H5 positions the travel pill 4px inside the rail's 1px border.
    // Keep the lifted lens and the touch coordinates on the optical centre.
    top: pillOver ? '4px' : style.value.top,
    left: pillOver ? '4px' : style.value.left,
    opacity: cover.value === 1 ? 0 : 1
  }))
  const raisedStyle = computed(() => ({ ...style.value, opacity: cover.value }))
  const face = computed(() => {
    const sample = journey.value
    if (!sample || !refracting.value) return
    const g = geometry.value
    return { x: sample.lens.x, w: g.w * g.sx, h: g.h * g.sy, up: sample.up,
      size: sample.size, zoom: 1 + TAB_BAR.magnify * sample.size }
  })
  // #endif
  let down = false, dragging = false, target = dock.active()
  let startX = 0, startY = 0, previous = 0, speed = 0, sampled = 0
  let ignoreUntil = 0, lastFrame = 0
  const frame = createFrameScheduler(render)
  let dispose = () => {}
  // #ifdef APP && VUE3-VAPOR
  const railLeft = computed(() => ((dock.viewport?.() || uni.getWindowInfo().windowWidth) - width.value) / 2 + (dock.railOffset?.() ?? 0))
  // #endif
  // #ifdef APP || H5
  // Browser and native compositors may deliver several touches between frames.
  // Advance the old goal up to each input, so a MOVE followed by UP cannot
  // erase the whole drag. On a late draw replay missed display intervals
  // through the original GlassTabBar springs, submitting just the last one.
  function advanceTravel(now: number, drawing = false) {
    if (!motion || !canLift.value || now <= lastFrame) return
    const elapsed = now - lastFrame
    // A single step crossing TAB_BAR.near also lowers the glass for the
    // whole step. Replay missed ticks even below the 50 ms render clamp.
    const interval = Math.ceil(1000 / 60)
    if (drawing && elapsed <= interval) return
    // Bound background/resume work. Two seconds covers even the longest
    // damped spring and avoids one loop per missed frame of an absent app.
    const duration = Math.min(elapsed, 2000)
    const count = Math.ceil(duration / interval)
    const step = duration / count
    const remaining = drawing ? 1 : 0
    for (let i = remaining; i < count; i++) motion.step(step / 1000)
    lastFrame = now - remaining * step
  }
  // #endif
  function render() {
    if (reduced.value || !dock.enabled()) return
    const now = Date.now()
    // #ifdef APP || H5
    advanceTravel(now, true)
    // #endif
    // Input delivery may have advanced the spring to this very draw.
    // Publish it without inventing another millisecond after release.
    const dt = clamp((now - lastFrame) / 1000, 0, .05)
    lastFrame = now
    // #ifdef APP || H5
    if (motion && canLift.value) {
      // A guarded route may reject a choice. Follow the value accepted by the host.
      if (!down) motion.select(dock.active())
      const sample = motion.step(dt)
      // #ifdef APP && VUE3-VAPOR
      // GlassTabBar stays alive while held even when every spring has
      // stopped. Tick its clock but don't queue identical native effects.
      const last = journey.value
      if (shader.value && motion.held && last && sample.moving &&
          last.up === sample.up && last.size === sample.size &&
          last.lens.grow === sample.lens.grow &&
          last.bar.x === sample.bar.x && last.bar.y === sample.bar.y &&
          last.bar.sx === sample.bar.sx && last.bar.sy === sample.bar.sy) {
        const a = last.lens, b = sample.lens
        let same = a.x === b.x && a.w === b.w && a.sy === b.sy
        // #ifdef APP-ANDROID
        // Do not rebuild an AGSL effect for spring noise below the rail's
        // output precision. Compare with the last submission, never a release.
        same ||= Math.abs(a.x - b.x) < .0001 && Math.abs(a.w - b.w) < .0001 && Math.abs(a.sy - b.sy) < .000001
        // #endif
        if (same) {
          frame.schedule()
          return
        }
      }
      // #endif
      journey.value = sample.moving ? sample : undefined
      position.value = state.x.value = sample.moving ? (sample.lens.x - rowInset) / cell.value - .5 : dock.active()
      lift.value = sample.size
      interacting.value = sample.up > .002
      if (sample.moving) frame.schedule()
      else motion = undefined
      return
    }
    // #endif
    const moving = state.step(target, down, Math.max(.001, dt))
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
    // #ifdef APP && VUE3-VAPOR
    trace?.finish(true)
    inputPhase++
    // #endif
    // #ifdef APP || H5
    advanceTravel(Date.now())
    motion?.release(false)
    // #endif
    if (dragging) ignoreUntil = Date.now() + 350
    preview.value = -1
    down = dragging = false
    move(dock.active())
  }
  function at(p: Point) {
    // #ifdef APP && VUE3-VAPOR
    if (dock.fluid === 'travel' || !measured.value.width) return (p.clientX - railLeft.value - rowInset) / cell.value - .5
    // #endif
    const left = measured.value.width ? measured.value.left : (uni.getWindowInfo().windowWidth - width.value) / 2
    return (p.clientX - left - rowInset) / cell.value - .5
  }
  function start(p: Point) {
    if (!dock.enabled()) return
    if (dock.fluid === 'travel' && reduced.value) return
    ignoreUntil = speed = 0
    startX = p.clientX
    startY = p.clientY
    sampled = Date.now()
    // #ifdef APP || H5
    advanceTravel(sampled)
    // #endif
    previous = at(p)
    down = true
    dragging = false
    preview.value = clamp(Math.round(previous), 0, dock.count() - 1)
    if (dock.isAction(preview.value)) {
      down = false
      preview.value = -1
      return
    }
    // #ifdef APP && VUE3-VAPOR
    inputPhase++
    if (trace && canLift.value) trace.start(sampled)
    // #endif
    // #ifdef APP || H5
    if (canLift.value) {
      const size = layout()
      if (!motion) motion = createTabBarMotion(size, dock.active())
      else motion.layout(size)
      const x = clamp(rowInset + (previous + .5) * cell.value, rowInset, size.w - rowInset - .001)
      motion.press({ x, y: size.h / 2 })
      state.x.velocity = state.jelly.value = state.jelly.velocity = stretch.value = 0
    }
    // #endif
    move(preview.value)
  }
  function track(p: Point, now = Date.now()) {
    if (!down) return
    const dx = Math.abs(p.clientX - startX), dy = Math.abs(p.clientY - startY)
    if (!dragging && dy > 8 && dy > dx) {
      ignoreUntil = Date.now() + 350
      cancel()
      return
    }
    if (!dragging && dx < 5) return
    dragging = true
    const raw = at(p)
    const elapsed = now - sampled
    if (elapsed > 0) speed = .35 * speed + .65 * (raw - previous) * 1000 / elapsed
    previous = raw
    sampled = now
    const index = releaseTab(raw, 0, dock.count() - 1)
    preview.value = dock.isAction(index) ? -1 : index
    // #ifdef APP && VUE3-VAPOR
    trace?.applied(now)
    // #endif
    // #ifdef APP || H5
    advanceTravel(now)
    motion?.move({ x: rowInset + (raw + .5) * cell.value, y: (height.value - 2) / 2 + p.clientY - startY })
    // #endif
    move(rubberBand(raw, dock.count() - 1))
  }
  function end(p?: Point) {
    if (!down) return
    // The final pointer sample and spring release belong to the same event.
    const up = Date.now()
    // #ifdef APP && VUE3-VAPOR
    // The final point synthesized below is not a received MOVE.
    trace?.finish(false, up)
    inputPhase++
    // #endif
    if (!dragging && p) track(p, up)
    if (!down) return
    const velocity = up - sampled > 80 ? 0 : clamp(speed, -8, 8)
    let projection = velocity
    // Keep velocity in the visual spring, but commit the slot under the pointer.
    if (dock.fluid === 'travel') projection = 0
    let dest = releaseTab(p ? at(p) : previous, projection, dock.count() - 1)
    // #ifdef APP || H5
    advanceTravel(up)
    if (motion?.held) {
      // Match GlassTabBar's release under the finger, even for a quick reversal.
      if (dragging && p) motion.move({ x: rowInset + (at(p) + .5) * cell.value, y: (height.value - 2) / 2 + p.clientY - startY })
      dest = motion.over
      motion.release(!dock.isAction(dest))
    }
    // #endif
    let commit = dragging
    // #ifdef APP && VUE3-VAPOR
    // Vapor can dispatch the button click several frames after touchend.
    // Commit the same slot on release so the panel and lens start together.
    // Leave commands and keyboard/accessibility clicks on the button path.
    if (!commit && p && canLift.value && dest === preview.value &&
        dest !== dock.active() && !dock.isAction(dest) && !dock.covered()) commit = true
    // #endif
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
    // #ifdef APP || H5
    if (motion) state.x.velocity = 0
    // #endif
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
    // #ifdef APP && VUE3-VAPOR
    trace?.raw()
    if (!e.touches?.length && e.changedTouches?.length === 1) return track(e.changedTouches[0])
    // #endif
    if (e.touches.length === 1) track(e.touches[0])
  }
  function touchEnd(e: Contact) { end(e.changedTouches?.[0]) }

  function remember(to: string) {
    if (!dock.enabled()) return
    handoff = { to, position: state.x.value, speed: state.x.velocity, at: Date.now() }
    // #ifdef APP && VUE3-VAPOR
    // Transfer ownership of the springs, never share a live solver between
    // two page clocks. A cached source will resume with its own selection.
    if (motion && !motion.held) {
      handoff.travel = motion
      motion = undefined
      journey.value = undefined
      move(dock.active())
    }
    // #endif
  }
  function resumeHandoff() {
    if (!handoff || !dock.enabled() || dock.covered() || handoff.to !== dock.key()) return
    const incoming = handoff
    handoff = undefined
    const age = Date.now() - incoming.at
    if (age < 0 || age >= 900) return
    position.value = state.x.value = incoming.position
    state.x.velocity = incoming.speed
    move(dock.active())
    // #ifdef APP && VUE3-VAPOR
    if (canLift.value && incoming.travel) {
      motion = incoming.travel
      motion.layout(layout())
      motion.select(dock.active())
      lastFrame = incoming.at
    }
    // #endif
  }
  // #ifdef APP && VUE3-VAPOR
  // navigateBack reveals the cached dock without running onMounted again.
  watch([dock.covered, dock.key], resumeHandoff, { flush: 'post' })
  // #endif
  watch(dock.active, value => { if (!down) move(value) })
  watch(dock.enabled, cancel)
  // #ifdef APP || H5
  watch([canLift, cell, height], () => {
    if (!motion) return
    // #ifdef APP && VUE3-VAPOR
    trace?.finish(true)
    // #endif
    motion = undefined
    journey.value = undefined
    frame.cancel()
    if (down) ignoreUntil = Date.now() + 350
    down = dragging = interacting.value = false
    preview.value = -1
    position.value = state.x.value = target = dock.active()
    lift.value = stretch.value = state.x.velocity = 0
    state.lift.value = state.lift.velocity = state.jelly.value = state.jelly.velocity = 0
  })
  // #endif
  watch(reduced, value => { if (value) cancel() })
  onMounted(() => {
    if (!dock.fluid) return
    resumeHandoff()
    // #ifdef APP-ANDROID && VUE3-VAPOR
    let timer: ReturnType<typeof setTimeout>
    let prepared = false, attached = false
    const clearInk = () => {
      // The bridge resolves IDs on the current page. A hidden page can
      // still own the effect even though its ink host is no longer found.
      if (attached) attached = paintGlassDock(inkId, 0, 0, 0, 0, 0, 1, false) === -1
      shader.value = false
    }
    const stopNative = watch([dock.enabled, refracting, dock.covered], ([enabled, glass, hidden], _, cleanup) => {
      clearTimeout(timer)
      if (hidden && dock.fluid === 'travel') return
      if (!glass && attached) {
        let current = true
        cleanup(() => { current = false })
        void nextTick(() => {
          if (current && !down && !interacting.value && !dock.covered()) clearInk()
        })
      }
      // The moving tab bar has its own foreground renderer. Only probe
      // motion preferences at rest, never run two RenderEffects together.
      if (dock.fluid === 'travel' && glass) return
      let attempts = 0
      const bind = () => {
        // A fixed dock has no lens node. Use the mounted rail for the
        // preference-only probe so a missing lens cannot hide reduced motion.
        const mode = bindGlass(barId, enabled ? id : barId, enabled && glass)
        if (mode === -1 && ++attempts < 10) timer = setTimeout(bind, 75)
        reduced.value = mode === 0
        if (mode === 1 && (!prepared || attached) && canLift.value && !refracting.value) {
          // A zero-sized lens prepares the program without applying a
          // RenderEffect to the resting labels or sampling a covered page.
          prepared = paintGlassDock(inkId, width.value - 2 * rowInset, 0, 0, 0, 0, 1, false) === 1
          if (prepared) attached = false
        }
      }
      timer = setTimeout(bind, glass ? 0 : 12)
    }, { immediate: true })
    // The ink host is persistent. Decide whether it owns the foreground
    // before Vue can mount a second (fallback) lens for the same frame.
    const labelMask = computed(() => {
      let mask = 0
      for (let i = 0; i < dock.count(); i++) if (dock.hasLabel?.(i)) mask |= 1 << i
      return mask
    })
    const stopInk = watch([face, () => dock.palette?.(), () => dock.dark?.(), labelMask], ([sample, colors, dark, labels]) => {
      if (!sample) { clearInk(); return }
      const bar = journey.value?.bar
      const mode = paintGlassDock(inkId, width.value - 2 * rowInset, sample.x - rowInset,
        sample.w, sample.h, sample.up, sample.zoom, !!dark,
        sample.size, height.value, colors?.page, colors?.track, colors?.label, labels, dock.count(), barId,
        bar?.x, bar?.y, bar?.sx, bar?.sy)
      if (mode === 0) reduced.value = true
      shader.value = mode === 1
      if (shader.value) {
        attached = prepared = true
        trace?.submitted()
      }
    }, { flush: 'pre' })
    dispose = () => { stopNative(); stopInk(); clearTimeout(timer); clearInk() }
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
      if (cell.value > 0 && height.value > 10 && optical.value && dock.enabled() && dock.fluid !== 'travel') {
        // Keep small Chinese labels legible when the rim cuts through a glyph.
        const filter = mountGlassFilter(bar, id + '-warp', cell.value, height.value - 10, 1)
        if (!filter) return
        const sync = watch([geometry, refracting], ([{ x, sx, sy }, active]) =>
          filter.move(x, sx, sy, active && bar.dataset.glassHost !== 'dock'), { immediate: true })
        cleanup(() => { sync(); filter.remove() })
      }
    }, { immediate: true })
    const travel = dock.fluid === 'travel'
    let mousePointer: number | undefined
    const press = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || (travel && mousePointer !== undefined)) return
      mousePointer = e.pointerId
      start(e)
    }
    const owns = (e: PointerEvent) => e.pointerType === 'mouse' && (!travel || mousePointer === e.pointerId)
    const drag = (e: PointerEvent) => { if (owns(e)) track(e) }
    const release = (e: PointerEvent) => {
      if (!owns(e)) return
      mousePointer = undefined
      end(e)
    }
    const abortMouse = () => { mousePointer = undefined; cancel() }
    const cancelPointer = (e: PointerEvent) => { if (owns(e)) abortMouse() }
    bar.addEventListener('pointerdown', press)
    window.addEventListener('pointermove', drag)
    window.addEventListener('pointerup', release)
    if (travel) window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', abortMouse)
    dispose = () => {
      stop()
      observer.disconnect()
      motion.removeEventListener('change', prefs)
      transparency.removeEventListener('change', prefs)
      bar.removeEventListener('pointerdown', press)
      window.removeEventListener('pointermove', drag)
      window.removeEventListener('pointerup', release)
      if (travel) window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', abortMouse)
    }
    // #endif
  })
  onBeforeUnmount(() => {
    // #ifdef APP && VUE3-VAPOR
    trace?.finish(true)
    // #endif
    dispose()
    frame.cancel()
  })
  // #ifdef APP && VUE3-VAPOR
  // Follow the spring centre continuously, including the gap between icons.
  function inkStyle(index: number) {
    if (!refracting.value || shader.value) return { transform: 'scale(1)' }
    const dx = position.value - index
    const sample = journey.value
    if (sample) {
      // A native view without a shader has one transform for the whole
      // label. Sample the same tabSeen profile at the artwork centre and
      // feather across its width as the cap runs over it.
      const g = geometry.value
      const diameter = Math.min(g.w * g.sx, g.h * g.sy)
      const x = -dx * cell.value
      const inset = sample.lens.w / 2 - Math.abs(x)
      const extent = Math.min(diameter, cell.value) / 4
      const t = clamp((inset + extent) / (2 * extent), 0, 1)
      const weight = t * t * (3 - 2 * t) * cover.value
      const within = clamp(inset, 0, diameter / 2)
      const profile = (depth: number, band: number) => {
        const u = clamp(depth / Math.max(.0001, band), 0, 1)
        return 1 - Math.sqrt(u * (2 - u))
      }
      const bend = .2 * diameter * sample.up * profile(within, .16 * diameter)
      const content = 17.5 * sample.up * profile(within + bend, 11.2)
      const zoom = 1 + TAB_BAR.magnify * sample.size * weight
      const shift = x * (zoom - 1) + Math.sign(x) * weight * (bend + content)
      return { transform: 'translateX(' + shift.toFixed(3) + 'px) scale(' + zoom.toFixed(4) + ')' }
    }
    const t = Math.max(0, 1 - Math.abs(dx) * 1.5)
    const strength = t * t * (3 - 2 * t) * Math.min(1, lift.value)
    return { transform: 'translateX(' + (dx * strength * 8) + 'px) scale(' + (1 + .12 * strength) + ')' }
  }
  // #endif
  return { id, barId, style,
    // #ifdef APP && VUE3-VAPOR
    readInputPhase: () => inputPhase,
    reduced, inkStyle, inkId, restingStyle, raisedStyle, shader, face, canLift, cover, reportRefraction: trace?.submitted,
    // #endif
    // #ifdef APP || H5
    railTransform,
    // #endif
    preview: computed(() => reduced.value ? -1 : preview.value), optical, refracting, touchStart, touchMove, touchEnd, cancel, remember,
    suppressClick: () => down && dragging || Date.now() < ignoreUntil }
}

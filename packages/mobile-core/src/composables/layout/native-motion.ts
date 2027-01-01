import { computed, type ComputedRef, type CSSProperties, type InjectionKey } from 'vue'
// #ifdef MP-WEIXIN || APP && VUE3-VAPOR
import { onBeforeUnmount, onMounted, provide, shallowRef, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { useDisplaySettings } from '../../stores/appearance/display-settings'
import { createFrameScheduler } from '../../utils/layout/frame-scheduler'
import { getWindowInfo } from './system-insets'
// #endif
// #ifdef APP && VUE3-VAPOR
import { bezierEase } from '../../utils/glass/native/native-glass-wave'
export const tabPanelMoving: InjectionKey<ComputedRef<boolean>> = Symbol('tab-panel-moving')
export const tabPanelHost: InjectionKey<string> = Symbol('tab-panel-host')
// #ifdef APP-ANDROID
import { readTabSlide, updateTabSlide } from '../../utils/glass/render/glass-bridge'
let serial = 0
function slideFraction(ticket: number) {
  try {
    return readTabSlide(ticket)
  } catch { return -1 }
}
// Projects built with an older native plugin keep the frame scheduler.
function nativeSlide(host: string, previous: string, next: string, direction: number,
  from: number, duration: number, elapsed: number, ticket: number, cancel = false, retired = '') {
  try {
    return updateTabSlide(host, previous, next, direction, from, duration, elapsed, ticket, cancel, retired) === 1
  } catch { return false }
}
// #endif

// Match the CSS timing functions in styles/tab-transition.scss.
const slideEase = bezierEase(0, 0, .58, 1)
const fadeEase = bezierEase(.42, 0, .58, 1)
// #endif

// A tab may replace its page, reveal an existing one or switch content in place.
// Only the matching destination can consume the most recent tap.
let pending: { key: string; direction: number; at: number; source?: string } | undefined

// A slow failure from an older route must not clear a later tap on the same item.
export function tabNavigationFailed(key: string) {
  const request = pending
  return () => {
    if (request?.key === key && pending === request) pending = undefined
  }
}

export function rememberNativeTab(key: string, direction: number, reduced = false, source?: string) {
  // #ifdef MP-WEIXIN || APP && VUE3-VAPOR
  pending = key && direction && Number.isFinite(direction) && !reduced
    ? { key, direction: Math.sign(direction), at: Date.now(), source }
    : undefined
  // #endif
}

type Frame = { offset: number; duration: number; progress: number; previous?: string; top: number; reserve?: number; ticket?: number }
type Options<K> = { header?: boolean; scroll?: (key: K) => number; panelHost?: string; prepare?: () => boolean; remount?: readonly K[] }
export const tabHeaderMotion: InjectionKey<ComputedRef<CSSProperties>> = Symbol('tab-header-motion')
// #ifdef APP && VUE3-VAPOR
// Vapor can clip an absolute child to the shorter incoming panel even
// with overflow: visible. Measure only the visible extent of the live host
// before the next layout, with the same scroll correction as the old panel.
function outgoingHeight(id: string, top: number, height: number) {
  const app = uni as unknown as {
    getElementById?(id: string): { getBoundingClientRect(): { top: number; height: number } } | null
  }
  try {
    const box = app.getElementById?.(id)?.getBoundingClientRect()
    if (!box) return
    const visible = Math.min(box.height, height - box.top) + top
    return Number.isFinite(visible) && visible > 0 ? Math.ceil(visible) : undefined
  } catch {
    // The host can already be detached during rapid navigation.
    return
  }
}

export const departingTabHeader: InjectionKey<ComputedRef<CSSProperties | undefined>> = Symbol('departing-tab-header')

// Vapor can expose the new props synchronously with the tab change. Keep
// the last rendered data, without cloning live controls or navigation guards.
export function useDepartingHeader<T>(motion: ComputedRef<CSSProperties | undefined> | undefined, read: () => T, warm = false) {
  const previous = shallowRef<T>()
  if (!motion) return previous
  const current = computed(read)
  let rendered = current.value
  // Keep noninteractive artwork decoded before the first slide. During a
  // turn the departing layer retains its last committed title and icon.
  if (warm) previous.value = rendered
  watch(current, value => {
    rendered = value
    if (warm && !motion.value) previous.value = value
  }, { flush: 'post' })
  watch(() => !!motion.value, leaving => {
    previous.value = leaving || warm ? rendered : undefined
  }, { flush: 'sync' })
  return previous
}
// #endif

function useTabFrame<K extends string>(scene: () => K, options: Options<K>, inPlace = false): ComputedRef<Frame | undefined> {
  // #ifdef MP-WEIXIN || APP && VUE3-VAPOR
  const display = useDisplaySettings()
  const frame = shallowRef<Frame>()
  let mounted = false
  let visible = true
  // #ifdef APP && VUE3-VAPOR
  // A newly attached Vapor view may miss the first CSS transition or
  // start it after an already mounted sibling. Drive all four transforms
  // from one clock, without waiting two extra frames for layout.
  let started = 0, from = 0
  // #ifdef APP-ANDROID
  let nativeFinish: ReturnType<typeof setTimeout> | undefined
  // #endif
  const position = (state: Frame, elapsed: number) =>
    from + (1 - from) * (state.offset ? slideEase : fadeEase)(Math.min(1, Math.max(0, elapsed / state.duration)))
  const draw = () => {
    const state = frame.value
    if (!state) return
    const elapsed = Date.now() - started
    if (elapsed < 0 || elapsed >= state.duration) return reset()
    const progress = position(state, elapsed)
    frame.value = { ...state, progress }
    paint.schedule()
  }
  // #endif
  // #ifdef MP-WEIXIN
  // Keep frame-by-frame work off the WeChat logic-to-view bridge.
  let finish: ReturnType<typeof setTimeout> | undefined
  const play = createFrameScheduler(() => {
    if (!frame.value) return
    frame.value = { ...frame.value, progress: 1 }
    finish = setTimeout(reset, frame.value.duration)
  })
  // #endif

  const paint = createFrameScheduler(() => {
    // #ifdef APP && VUE3-VAPOR
    draw()
    // #endif
    // #ifdef MP-WEIXIN
    play.schedule()
    // #endif
  })
  function start(at = Date.now()) {
    // #ifdef APP && VUE3-VAPOR
    started = at
    // #ifdef APP-ANDROID
    const current = frame.value
    if (current?.ticket) {
      // No Vue reconciliation on display ticks. The UI thread owns all
      // four transforms until the same deadline as the logical panels.
      const ticket = current.ticket
      const complete = () => {
        if (frame.value !== current) return
        const fraction = slideFraction(ticket)
        if (fraction >= 0 && fraction < 1 && Date.now() - at < current.duration + 1200) {
          // Vapor can still be mounting the incoming view at the original
          // deadline. Keep both panels alive until the last native draw.
          nativeFinish = setTimeout(complete, Math.max(16, (1 - fraction) * current.duration))
        } else reset(true)
      }
      nativeFinish = setTimeout(complete, Math.max(0, current.duration - (Date.now() - at)))
      return
    }
    // #endif
    // #endif
    paint.schedule()
  }

  function reset(completed = false, keepHeader = false) {
    paint.cancel()
    // #ifdef APP-ANDROID && VUE3-VAPOR
    clearTimeout(nativeFinish)
    if (frame.value?.ticket && options.panelHost)
      nativeSlide(options.panelHost, '', '', 0, 0, 0, 0, frame.value.ticket, !completed)
    // #endif
    // #ifdef MP-WEIXIN
    play.cancel()
    clearTimeout(finish)
    // #endif
    if (!keepHeader) frame.value = undefined
  }

  function enter(key: K, previous?: K, interrupted?: Frame) {
    if (!visible || !pending || pending.key !== key) {
      if (interrupted) reset()
      return
    }
    const tap = pending
    pending = undefined
    // A failed or interrupted navigation must not animate a later ordinary visit.
    const elapsed = Date.now() - tap.at
    if (elapsed < 0 || elapsed > 2500) return reset()
    const fade = display?.settings.motion === '淡入'
    const viewport = getWindowInfo()
    const width = fade ? 0 : viewport.windowWidth
    if (!fade && !(width > 0)) return reset()
    // On return from a separate route the cached tab is not the departing page.
    if (!inPlace || (tap.source && tap.source !== previous)) previous = undefined
    // A second tap can arrive before Android has drawn B. Keep A and
    // its title until C commits. B has never been visible and can retire.
    const skipped = previous && !fade && interrupted?.ticket && !interrupted.progress &&
      interrupted.previous && interrupted.previous !== key ? previous : undefined
    reset(false, !!skipped)
    if (skipped) previous = interrupted!.previous as K
    const top = previous && options.scroll ? options.scroll(key) - options.scroll(previous) : 0
    const offset = width * tap.direction
    let duration = fade ? 220 : 300
    let progress = 0
    let reserve: number | undefined, ticket: number | undefined
    const at = previous && mounted ? tap.at : Date.now()
    // #ifdef APP && VUE3-VAPOR
    // On A → B → A, swap the same pair in place. Only traverse the
    // distance already travelled, starting at the last painted position.
    if (previous && interrupted?.previous === key && interrupted.offset === -offset) {
      if (!interrupted.progress) return
      progress = 1 - interrupted.progress
      duration *= interrupted.progress
    }
    from = progress
    if (previous && options.panelHost) {
      // #ifdef APP-ANDROID
      if (mounted && offset && options.header) {
        const token = ++serial
        // On A → B → C, A may remain visible until Vapor commits C.
        // Keep it out of the way even when the first transition was cancelled.
        const retired = skipped ?? (interrupted?.ticket && interrupted.previous !== key ? interrupted.previous : '')
        if (nativeSlide(options.panelHost, previous, key, tap.direction, from, duration,
          Date.now() - at, token, false, retired)) ticket = token
      }
      // #endif
      reserve = outgoingHeight(options.panelHost, top, viewport.windowHeight)
    }
    // #endif
    const state = { offset, duration, progress, previous, top, reserve, ticket }
    // #ifdef APP && VUE3-VAPOR
    // Include setup and native measurements in the initial displacement.
    if (previous && !ticket) state.progress = position(state, Date.now() - at)
    // #endif
    frame.value = state
    if (mounted) start(at)
  }

  watch(scene, (key, previous) => {
    let interrupted = frame.value
    // #ifdef APP-ANDROID && VUE3-VAPOR
    if (interrupted?.ticket) {
      const fraction = slideFraction(interrupted.ticket)
      const elapsed = fraction < 0 ? Date.now() - started : fraction * interrupted.duration
      interrupted = { ...interrupted, progress: position(interrupted, elapsed) }
    }
    // #endif
    enter(key, previous, interrupted)
  }, { immediate: true, flush: 'sync' })
  onMounted(() => {
    mounted = true
    if (frame.value) start()
  })
  onShow(() => { visible = true; enter(scene()) })
  onHide(() => { visible = false; reset() })
  onBeforeUnmount(() => reset())

  // #ifdef APP && VUE3-VAPOR
  provide(tabPanelMoving, computed(() => !!frame.value))
  // #ifdef APP-ANDROID
  if (inPlace && options.header && options.panelHost) provide(tabPanelHost, options.panelHost)
  // #endif
  // #endif
  // The header can be outside the scroll body but must use the same frames.
  if (options.header) {
    provide(tabHeaderMotion, computed(() => panelStyle(frame.value, false)))
    // #ifdef APP && VUE3-VAPOR
    if (inPlace) provide(departingTabHeader, computed(() => frame.value?.previous ? panelStyle(frame.value, true) : undefined))
    // #endif
  }
  return computed(() => frame.value)
  // #endif
  // #ifndef MP-WEIXIN || APP && VUE3-VAPOR
  return computed(() => undefined)
  // #endif
}

function panelStyle(frame: Frame | undefined, leaving: boolean): CSSProperties {
  if (!frame) return {}
  const shift = leaving ? -frame.progress : 1 - frame.progress
  const style: CSSProperties = {
    // #ifdef MP-WEIXIN
    transitionProperty: frame.offset ? 'transform' : 'opacity',
    transitionTimingFunction: frame.offset ? 'ease-out' : 'ease-in-out',
    transitionDuration: frame.progress ? frame.duration + 'ms' : '0ms',
    // #endif
    ...(frame.ticket ? {} : frame.offset
      ? { transform: 'translateX(' + Math.round(frame.offset * shift * 1000) / 1000 + 'px)' }
      : { opacity: leaving ? 1 - frame.progress : frame.progress }),
    ...(leaving ? {
      position: 'absolute', left: '0px', top: frame.top + 'px', width: '100%', pointerEvents: 'none'
    } : {})
  }
  // #ifdef MP-WEIXIN
  // The WeChat logic thread cannot read the view's motion media query.
  // Override both initial frames in WXSS, including the departing panel.
  style.opacity = 'var(--mobile-tab-' + (leaving ? 'old' : 'new') + ', ' + (style.opacity ?? 1) + ')'
  if (frame.offset) style.transform = 'var(--mobile-tab-position, ' + style.transform + ')'
  // #endif
  return style
}

// Separate routes animate their own view. In-place tabs share both live panels.
export function useSceneMotion(scene: () => string, options: Pick<Options<string>, 'header'> = {}) {
  const frame = useTabFrame(scene, options)
  return computed(() => panelStyle(frame.value, false))
}

// In-place tabs can slide both live views, with no screenshot or copied data.
// Keep only the current view in layout. Release the previous view on settle,
// interruption or page hide, even if its content is taller than the new one.
type Panel = { id?: string; prepared?: boolean; visible: boolean; leaving: boolean; style: CSSProperties }
export function useTabPanels<K extends string>(scene: () => K, keys: readonly K[], options: Options<K> = {}) {
  const frame = useTabFrame(scene, options, true)
  // #ifdef APP && VUE3-VAPOR
  // Opt in only for panels whose data and permissions are gated by visibility.
  // Keep their live layout out of the scroll flow. An idle turn prepares one
  // sibling at a time, and a new gesture or page hide cancels pending work.
  const prepared = shallowRef<readonly K[]>([])
  if (options.prepare && options.panelHost && options.header) {
    watch([options.prepare, frame, scene], ([ready, moving, current], _, cleanup) => {
      // A form which must reset after leaving can still prepare a fresh
      // instance on the next idle turn. Never unmount it during a reversal.
      const fresh = options.remount?.includes(current)
      if (fresh && prepared.value.includes(current))
        prepared.value = prepared.value.filter(key => key !== current)
      if (!ready || moving) return
      if (!fresh && !prepared.value.includes(current)) prepared.value = [...prepared.value, current]
      const complete = () => prepared.value.length === keys.length - (fresh ? 1 : 0)
      if (complete()) return
      let timer: ReturnType<typeof setTimeout>
      const next = () => {
        if (!options.prepare?.() || frame.value || scene() !== current) return
        const key = keys.find(k => k !== current && !prepared.value.includes(k))
        if (!key) return
        prepared.value = [...prepared.value, key]
        if (!complete()) timer = setTimeout(next, 120)
      }
      timer = setTimeout(next, 120)
      cleanup(() => clearTimeout(timer))
    }, { immediate: true, flush: 'sync' })
  }
  // #endif
  return computed(() => {
    const current = scene()
    const panels = {} as Record<K, Panel>
    for (const key of keys) {
      const leaving = key !== current && key === frame.value?.previous
      const visible = key === current || leaving
      const style: CSSProperties = visible ? panelStyle(frame.value, leaving) : {}
      if (key === current && frame.value?.reserve) style.minHeight = frame.value.reserve + 'px'
      panels[key] = { visible, leaving, style }
      // #ifdef APP && VUE3-VAPOR
      if (options.panelHost && options.header) {
        // #ifdef APP-HARMONY
        // A prepared panel reuses its native view. Reverse the hidden or
        // departing panel's absolute positioning when it owns page height.
        if (options.prepare && key === current) {
          style.position = 'relative'
          style.top = '0px'
          style.left = '0px'
          style.pointerEvents = 'auto'
        }
        // #endif
        // #ifdef APP-ANDROID
        panels[key].id = options.panelHost + '-' + key
        // #endif
        if (prepared.value.includes(key)) {
          panels[key].prepared = true
          if (!visible) panels[key].style = {
            position: 'absolute', top: '0px', left: '0px', width: '100%', opacity: 0, pointerEvents: 'none'
          }
        }
      }
      // #endif
    }
    return panels
  })
}

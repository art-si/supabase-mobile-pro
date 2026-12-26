import { computed, type ComputedRef, type CSSProperties, type InjectionKey } from 'vue'
// #ifdef MP-WEIXIN || APP && VUE3-VAPOR
import { onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { useDisplaySettings } from './display-settings'
import { createFrameScheduler } from './frame-scheduler'
import { getWindowInfo } from './system-insets'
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

type Frame = { offset: number; duration: number; running: boolean; previous?: string; top: number }
type Options<K> = { header?: boolean; scroll?: (key: K) => number }
export const tabHeaderMotion: InjectionKey<ComputedRef<CSSProperties>> = Symbol('tab-header-motion')
// #ifdef APP && VUE3-VAPOR
export const departingTabHeader: InjectionKey<ComputedRef<CSSProperties | undefined>> = Symbol('departing-tab-header')

// Read plain presentation data before Vue updates the child's props. Never
// mount the previous header's event handlers, actions or navigation guards.
export function useDepartingHeader<T>(motion: ComputedRef<CSSProperties | undefined> | undefined, read: () => T) {
  const previous = shallowRef<T>()
  if (motion) watch(() => !!motion.value, leaving => {
    previous.value = leaving ? read() : undefined
  }, { flush: 'sync' })
  return previous
}
// #endif

function useTabFrame<K extends string>(scene: () => K, options: Options<K>): ComputedRef<Frame | undefined> {
  // #ifdef MP-WEIXIN || APP && VUE3-VAPOR
  const display = useDisplaySettings()
  const entry = shallowRef<Omit<Frame, 'running'>>()
  const running = ref(false)
  let mounted = false
  let visible = true
  let finish: ReturnType<typeof setTimeout> | undefined
  const play = createFrameScheduler(() => {
    if (!entry.value) return
    running.value = true
    finish = setTimeout(reset, entry.value.duration)
  })
  // Give the renderer a frame to commit the zero-duration starting position.
  const paint = createFrameScheduler(play.schedule)

  function reset() {
    paint.cancel()
    play.cancel()
    clearTimeout(finish)
    entry.value = undefined
    running.value = false
  }

  function enter(key: K, previous?: K) {
    if (!visible || !pending || pending.key !== key) return
    const tap = pending
    pending = undefined
    // A failed or interrupted navigation must not animate a later ordinary visit.
    const elapsed = Date.now() - tap.at
    if (elapsed < 0 || elapsed > 2500) return
    reset()
    const fade = display?.settings.motion === '淡入'
    const width = fade ? 0 : getWindowInfo().windowWidth
    if (!fade && !(width > 0)) return
    // On return from a separate route the cached tab is not the departing page.
    if (tap.source && tap.source !== previous) previous = undefined
    const top = previous && options.scroll ? options.scroll(key) - options.scroll(previous) : 0
    entry.value = { offset: width * tap.direction, duration: fade ? 220 : 300, previous, top }
    if (mounted) paint.schedule()
  }

  watch(scene, (key, previous) => {
    reset()
    enter(key, previous)
  }, { immediate: true, flush: 'sync' })
  onMounted(() => {
    mounted = true
    if (entry.value) paint.schedule()
  })
  onShow(() => { visible = true; enter(scene()) })
  onHide(() => { visible = false; reset() })
  onBeforeUnmount(reset)

  const frame = computed(() => entry.value && { ...entry.value, running: running.value })
  // The header can be outside the scroll body but must use the same frames.
  if (options.header) {
    provide(tabHeaderMotion, computed(() => panelStyle(frame.value, false)))
    // #ifdef APP && VUE3-VAPOR
    provide(departingTabHeader, computed(() => frame.value?.previous ? panelStyle(frame.value, true) : undefined))
    // #endif
  }
  return frame
  // #endif
  // #ifndef MP-WEIXIN || APP && VUE3-VAPOR
  return computed(() => undefined)
  // #endif
}

function panelStyle(frame: Frame | undefined, leaving: boolean): CSSProperties {
  if (!frame) return {}
  const away = frame.running === leaving
  const style: CSSProperties = {
    transitionProperty: frame.offset ? 'transform' : 'opacity',
    transitionTimingFunction: frame.offset ? 'ease-out' : 'ease-in-out',
    transitionDuration: frame.running ? frame.duration + 'ms' : '0ms',
    ...(frame.offset
      ? { transform: 'translateX(' + (away ? (leaving ? -frame.offset : frame.offset) : 0) + 'px)' }
      : { opacity: away ? 0 : 1 }),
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

// A separate route owns only its incoming view. The dock remains outside.
export function useSceneMotion(scene: () => string, options: Pick<Options<string>, 'header'> = {}) {
  const frame = useTabFrame(scene, options)
  return computed(() => panelStyle(frame.value, false))
}

// In-place tabs can slide both live views, with no screenshot or copied data.
// Keep only the current view in layout. Release the previous view on settle,
// interruption or page hide, even if its content is taller than the new one.
type Panel = { visible: boolean; leaving: boolean; style: CSSProperties }
export function useTabPanels<K extends string>(scene: () => K, keys: readonly K[], options: Options<K> = {}) {
  const frame = useTabFrame(scene, options)
  return computed(() => {
    const current = scene()
    const panels = {} as Record<K, Panel>
    for (const key of keys) {
      const leaving = key !== current && key === frame.value?.previous
      const visible = key === current || leaving
      panels[key] = { visible, leaving, style: visible ? panelStyle(frame.value, leaving) : {} }
    }
    return panels
  })
}

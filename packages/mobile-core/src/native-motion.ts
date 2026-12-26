import { computed } from 'vue'
// #ifdef MP-WEIXIN || APP && VUE3-VAPOR
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { useDisplaySettings } from './display-settings'
import { createFrameScheduler } from './frame-scheduler'

// A tab may replace its page, reveal an existing one or switch content in place.
// Only the matching destination can consume the most recent tap.
let pending: { key: string; direction: number; at: number } | undefined
// #endif

export function rememberNativeTab(key: string, direction: number, reduced = false) {
  // #ifdef MP-WEIXIN || APP && VUE3-VAPOR
  pending = key && direction && Number.isFinite(direction) && !reduced
    ? { key, direction: Math.sign(direction), at: Date.now() }
    : undefined
  // #endif
}

// Bind to the content only. The dock and fixed overlays stay outside the transform.
export function useSceneMotion(scene: () => string) {
  // #ifdef MP-WEIXIN || APP && VUE3-VAPOR
  const display = useDisplaySettings()
  const entry = shallowRef<{ offset: number; duration: number }>()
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

  function enter(key: string) {
    if (!visible || !pending || pending.key !== key) return
    const tap = pending
    pending = undefined
    // A failed or interrupted navigation must not animate a later ordinary visit.
    if (Date.now() - tap.at > 2500) return
    reset()
    const fade = display?.settings.motion === '淡入'
    const width = fade ? 0 : (typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()).windowWidth
    if (!fade && !(width > 0)) return
    entry.value = { offset: width * tap.direction, duration: fade ? 220 : 300 }
    if (mounted) paint.schedule()
  }

  watch(scene, key => {
    reset()
    enter(key)
  }, { immediate: true, flush: 'sync' })
  onMounted(() => {
    mounted = true
    if (entry.value) paint.schedule()
  })
  onShow(() => { visible = true; enter(scene()) })
  onHide(() => { visible = false; reset() })
  onBeforeUnmount(reset)

  return computed(() => {
    const current = entry.value
    if (!current) return {}
    return {
      transitionProperty: current.offset ? 'transform' : 'opacity',
      transitionTimingFunction: current.offset ? 'ease-out' : 'ease-in-out',
      transitionDuration: running.value ? current.duration + 'ms' : '0ms',
      ...(current.offset
        ? { transform: 'translateX(' + (running.value ? 0 : current.offset) + 'px)' }
        : { opacity: running.value ? 1 : 0 })
    }
  })
  // #endif
  // #ifndef MP-WEIXIN || APP && VUE3-VAPOR
  return computed(() => ({}))
  // #endif
}

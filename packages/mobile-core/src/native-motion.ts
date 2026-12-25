import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useDisplaySettings } from './display-settings'
import { pageMotion, cssEase } from './glass-page-motion'

// Animate only the content. Fixed navigation and popup anchors must stay put.
export function useSceneMotion(scene: () => string, mode?: 'fade') {
  const display = useDisplaySettings()
  const entering = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  // #ifdef APP && VUE3-VAPOR
  watch(scene, () => {
    // #ifndef APP-ANDROID
    if (!mode) return
    // #endif
    if (mode === 'fade' && display?.settings.glass === '无') return
    clearTimeout(timer)
    entering.value = true
    timer = setTimeout(() => { entering.value = false }, mode === 'fade' ? 16 : 64)
  }, { immediate: !mode })
  onBeforeUnmount(() => clearTimeout(timer))
  // #endif
  return computed(() => {
    // #ifdef APP && VUE3-VAPOR
    if (mode === 'fade') return {
      transitionProperty: 'opacity',
      transitionTimingFunction: cssEase(pageMotion.ease),
      transitionDuration: entering.value ? '0ms' : pageMotion.feed.ms + 'ms',
      opacity: entering.value ? pageMotion.feed.opacity : 1
    }
    // #endif
    // #ifdef APP-ANDROID && VUE3-VAPOR
    const slide = display?.settings.motion !== '淡入'
    return {
      transitionProperty: 'opacity, transform',
      transitionTimingFunction: 'ease-out',
      transitionDuration: entering.value ? '0ms' : slide ? '270ms' : '220ms',
      opacity: entering.value ? .35 : 1,
      transform: entering.value && slide ? 'translateX(16px)' : 'translateX(0px)'
    }
    // #endif
    // #ifndef APP-ANDROID && VUE3-VAPOR
    return {}
    // #endif
  })
}

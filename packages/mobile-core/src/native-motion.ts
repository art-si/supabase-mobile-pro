import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useDisplaySettings } from './display-settings'

// Animate only the content. Fixed navigation and popup anchors must stay put.
export function useSceneMotion(scene: () => string) {
  const display = useDisplaySettings()
  const entering = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  // #ifdef APP-ANDROID && VUE3-VAPOR
  watch(scene, () => {
    clearTimeout(timer)
    entering.value = true
    timer = setTimeout(() => { entering.value = false }, 64)
  }, { immediate: true })
  onBeforeUnmount(() => clearTimeout(timer))
  // #endif
  return computed(() => {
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

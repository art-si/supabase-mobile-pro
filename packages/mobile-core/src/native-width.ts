import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

/** Ignore a selector response if a new layout arrived or the component was removed. */
export function useNativeWidth(selector: string) {
  const scope = getCurrentInstance()?.proxy
  const nativeWidth = ref(0)
  let revision = 0
  let active = true
  function measureNativeWidth() {
    if (!active || !scope) return
    const current = ++revision
    uni.createSelectorQuery().in(scope).select(selector).boundingClientRect(result => {
      const box = Array.isArray(result) ? result[0] : result
      const width = Number(box?.width)
      if (active && current === revision && Number.isFinite(width) && width > 0) nativeWidth.value = width
    }).exec()
  }
  onMounted(() => { void nextTick(measureNativeWidth) })
  onBeforeUnmount(() => { active = false })
  return { nativeWidth, measureNativeWidth }
}

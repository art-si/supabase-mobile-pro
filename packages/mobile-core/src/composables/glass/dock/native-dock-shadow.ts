import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { updateGlassDockShadow } from '../../../utils/glass/render/glass-bridge'

// The feed shadow needs three Gaussian standard deviations and its 4px
// vertical displacement on either side of the actual native border box.
const pad = 3 * 18 / 2 + 4

export function useDockShadow(id: string, rail: string, enabled: Readonly<Ref<boolean>>, dark: Readonly<Ref<boolean>>,
  width: Readonly<Ref<number>>, height: Readonly<Ref<number>>) {
  const fallback = ref(false)
  let mounted = false, visible = true, bound = false, version = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    version++
    clearTimeout(retry)
  }
  function release() {
    cancel()
    if (!bound) return
    bound = false
    try { updateGlassDockShadow(id, rail, false, dark.value) } catch { /* Detached view. */ }
  }
  function refresh() {
    if (!mounted || !visible || !enabled.value) { release(); return }
    cancel()
    const ticket = version
    function bind(attempt: number) {
      if (ticket !== version) return
      let state = 0
      try { state = updateGlassDockShadow(id, rail, true, dark.value) }
      catch { /* Older hosts keep the view's own shadow. */ }
      if (state === -1 && attempt < 4) {
        retry = setTimeout(() => bind(attempt + 1), 80)
        return
      }
      bound = state === 1
      fallback.value = !bound
    }
    void nextTick(() => bind(0))
  }
  onMounted(() => { mounted = true; refresh() })
  onPageShow(() => { visible = true; refresh() })
  onPageHide(() => { visible = false; release() })
  watch([enabled, dark], refresh, { flush: 'pre' })
  onBeforeUnmount(() => { mounted = false; release() })
  // Native layout listeners measure both views after rotation/text changes.
  // The absolute origin is the padding box, 1px inside the rail border.
  const style = computed(() => ({
    left: -pad - 1 + 'px', top: -pad - 1 + 'px',
    width: width.value + 2 * pad + 'px', height: height.value + 2 * pad + 'px'
  }))
  return { style, fallback }
}

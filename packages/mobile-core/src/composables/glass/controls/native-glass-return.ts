import { onHide, onPageHide, onPageShow, onShow } from '@dcloudio/uni-app'
import { getCurrentInstance, onBeforeUnmount } from 'vue'

type Layer = { hide: () => void; show: () => void }
const pageLayers = new WeakMap<object, Set<Layer>>()

// Returning to an Android activity can replace its canvas backing store
// without remounting the Vue component. First paint belongs to onMounted.
export function useNativeGlassReturn(repaint: () => void, pause?: () => void) {
  let hidden = false
  function hide() {
    if (hidden) return
    hidden = true
    pause?.()
  }
  function show() {
    if (!hidden) return
    hidden = false
    repaint()
  }
  // In Vapor a cached route can return through its page root while the
  // component host remains mounted. Both notifications share one transition.
  const page = getCurrentInstance()?.root
  if (page) {
    let layers = pageLayers.get(page)
    if (!layers) {
      const group = new Set<Layer>()
      pageLayers.set(page, group)
      onHide(() => { for (const layer of group) layer.hide() }, page)
      onShow(() => { for (const layer of group) layer.show() }, page)
      layers = group
    }
    const layer = { hide, show }
    layers.add(layer)
    onBeforeUnmount(() => { layers.delete(layer) })
  }
  onPageHide(hide)
  onPageShow(show)
}

import { onPageHide, onPageShow } from '@dcloudio/uni-app'

// Returning to an Android activity can replace its canvas backing store
// without remounting the Vue component. First paint belongs to onMounted.
export function useNativeGlassReturn(repaint: () => void) {
  let hidden = false
  onPageHide(() => { hidden = true })
  onPageShow(() => {
    if (!hidden) return
    hidden = false
    repaint()
  })
}

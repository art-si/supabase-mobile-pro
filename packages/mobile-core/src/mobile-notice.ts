import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import type { GlassNotice } from './glass-toasts'

type PageNotice = {
  title: string
  icon?: 'none' | 'success' | 'error'
  kind?: GlassNotice['kind']
  duration?: number
}

let present: ((notice: PageNotice) => boolean) | undefined

// Only for feedback on the current page. Keep platform prompts, loading
// indicators and messages that must survive navigation with uni itself.
export function showMobileNotice(notice: PageNotice) {
  if (present?.(notice)) return
  const { title, icon = 'none', duration = 2200 } = notice
  uni.showToast({ title, icon, duration })
}

export function usePageNotices(enabled: Readonly<Ref<boolean>>) {
  const message = ref('')
  const notice = ref<GlassNotice>()
  let sequence = 0
  function show({ title, duration, kind, icon }: PageNotice) {
    if (!enabled.value || !title) return false
    notice.value = {
      kind: kind ?? (icon === 'success' || icon === 'error' ? icon : 'info'),
      duration: duration ?? 2200, sequence: ++sequence,
    }
    message.value = title
    return true
  }
  function clear() {
    message.value = ''
    notice.value = undefined
  }
  function attach() { present = show }
  function detach() {
    if (present === show) present = undefined
    clear()
  }
  // A cached page may be unmounted after its successor has taken focus.
  onMounted(attach)
  onPageShow(attach)
  onPageHide(detach)
  onBeforeUnmount(detach)
  watch(enabled, value => { if (!value) clear() })
  return { message, notice }
}

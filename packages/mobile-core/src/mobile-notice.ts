import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import type { GlassNotice } from './glass-toasts'

type PageNotice = {
  title: string
  icon?: 'none' | 'success' | 'error'
  kind?: GlassNotice['kind']
  duration?: number
}

let foreground: { show: (notice: PageNotice) => boolean; clear: () => void } | undefined

// Only for feedback on the current page. Keep platform prompts, loading
// indicators and messages that must survive navigation with uni itself.
export function showMobileNotice(notice: PageNotice) {
  if (foreground?.show(notice)) return
  const { title, icon = 'none', duration = 2200 } = notice
  uni.showToast({ title, icon, duration })
}

/** Clear feedback before opening another dialog, including the native fallback. */
export function hideMobileNotice() {
  foreground?.clear()
  uni.hideToast()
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
  const host = { show, clear }
  function attach() { foreground = host }
  function detach() {
    if (foreground === host) foreground = undefined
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

import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import type { GlassNotice } from '../glass/glass-toasts'
import { attachNoticeHost, detachNoticeHost, type PageNotice } from '../../utils/layout/notice-host'
export { showMobileNotice, hideMobileNotice } from '../../utils/layout/notice-host'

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
  function attach() { attachNoticeHost(host) }
  function detach() { detachNoticeHost(host) }
  // A cached page may be unmounted after its successor has taken focus.
  onMounted(attach)
  onPageShow(attach)
  onPageHide(detach)
  onBeforeUnmount(detach)
  watch(enabled, value => { if (!value) clear() })
  return { message, notice }
}

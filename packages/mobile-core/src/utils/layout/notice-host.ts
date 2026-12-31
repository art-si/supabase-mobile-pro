import type { GlassNotice } from '../../composables/glass/glass-toasts'

export type PageNotice = {
  title: string
  icon?: 'none' | 'success' | 'error'
  kind?: GlassNotice['kind']
  duration?: number
}

type Host = { show: (notice: PageNotice) => boolean; clear: () => void }
let foreground: Host | undefined

// Keep storage and preferences usable before any page has mounted.
export function attachNoticeHost(host: Host) { foreground = host }
export function detachNoticeHost(host: Host) {
  if (foreground === host) foreground = undefined
  host.clear()
}

// Only for feedback on the current page. Platform prompts and messages
// that must survive navigation stay with uni itself.
export function showMobileNotice(notice: PageNotice) {
  if (foreground?.show(notice)) return
  const { title, icon = 'none', duration = 2200 } = notice
  uni.showToast({ title, icon, duration })
}

export function hideMobileNotice() {
  foreground?.clear()
  uni.hideToast()
}

// #ifdef APP && VUE3-VAPOR
import { openDeviceLink } from '@/uni_modules/mobile-pro-links'
// #endif

export async function openNativeWebsite(url: string): Promise<void> {
  if (/^https?:\/\//i.test(url)) {
    // #ifdef APP && VUE3-VAPOR
    if (await openDeviceLink(url)) return
    // #endif
  }
  throw new Error('暂时无法打开浏览器。')
}

export async function openNativeMailDraft(url: string): Promise<boolean> {
  // #ifdef APP && VUE3-VAPOR
  if (/^mailto:/i.test(url)) return openDeviceLink(url)
  // #endif
  return false
}

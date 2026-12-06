import { mapLinks, type MapLinkPlace, type MapProvider } from './map-links'
// #ifdef APP && VUE3-VAPOR
import { openDeviceLink } from '@/uni_modules/mobile-pro-links'
// #endif

export async function openNativeMapLink(provider: MapProvider, place: MapLinkPlace, webOnly = false): Promise<'attempted' | 'web'> {
  // #ifdef APP && VUE3-VAPOR
  let platform: 'ios' | 'android' = 'android'
  // #ifdef APP-IOS
  platform = 'ios'
  // #endif
  const urls = mapLinks(provider, place, platform)
  if (!await openDeviceLink(webOnly ? urls.web : urls.app)) throw new Error('未能打开所选地图。')
  // The OS accepted the request; that does not prove a map app is installed or navigation started.
  return webOnly ? 'web' : 'attempted'
  // #endif
  throw new Error('当前环境暂不支持原生地图跳转。')
}

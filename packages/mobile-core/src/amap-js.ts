import { createBrowserSdkLoader } from './browser-sdk'
import type { MobileMapSdk } from './map'

type AmapWindow = Window & {
  AMap?: MobileMapSdk
  _AMapSecurityConfig?: { serviceHost: string }
}

/** H5 only. The public Web JS key is not the server security code. */
export function createAmapBrowserLoader(publicKey: string) {
  const key = publicKey.trim()
  const mapWindow = () => window as AmapWindow
  const loader = createBrowserSdkLoader<MobileMapSdk>({
    url: () => 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(key),
    readSdk: () => mapWindow().AMap,
    async prepare() {
      const host = new URL('/_AMapService', window.location.origin)
      const ready = await fetch(host.href + '/health', { cache: 'no-store', credentials: 'same-origin' })
      if (ready.status !== 204) throw new Error('地图安全代理尚未接通')
      mapWindow()._AMapSecurityConfig = { serviceHost: host.href }
    },
    loadError: () => new Error('互动地图暂不可用')
  })
  return () => {
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return Promise.reject(new Error('地图尚未配置'))
    return loader()
  }
}

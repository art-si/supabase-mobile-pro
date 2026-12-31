import { createBrowserSdkLoader } from '../../account/browser-sdk'
import type { MobileMapSdk } from '../map'

type AmapWindow = Window & {
  AMap?: MobileMapSdk
  _AMapSecurityConfig?: { serviceHost: string }
}

export function amapScriptUrl(key: string, plugins: readonly string[] = []) {
  const url = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(key.trim())
  return plugins.length ? url + '&plugin=' + plugins.map(name => encodeURIComponent('AMap.' + name)).join(',') : url
}

type PluginSdk = { Geocoder?: unknown; Driving?: unknown; plugin?: (names: string[], ready: () => void) => void }

export function ensureAmapPlugin(sdk: PluginSdk, name: 'Geocoder' | 'Driving', timeoutMs = 8000): Promise<boolean> {
  if (sdk[name]) return Promise.resolve(true)
  const load = sdk.plugin
  if (!load) return Promise.resolve(false)
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), timeoutMs)
    load.call(sdk, ['AMap.' + name], () => {
      clearTimeout(timer)
      resolve(Boolean(sdk[name]))
    })
  })
}

// Hosts using a custom proxy or a platform-specific security configuration retain that policy.
export function createAmapSdkLoader<T>(options: {
  key: string
  plugins: string[]
  readSdk: () => T | undefined
  prepare: () => void | Promise<void>
  ready?: (sdk: T) => void | Promise<void>
  loadError?: () => Error
  timeoutError?: () => Error
}) {
  return createBrowserSdkLoader<T>({
    ...options,
    url: () => amapScriptUrl(options.key, options.plugins),
    loadError: options.loadError ?? (() => new Error('高德地图服务加载失败')),
  })
}

export async function prepareAmapProxy(serviceHost = '') {
  const host = new URL(serviceHost.trim() || '/_AMapService', window.location.origin)
  if (host.protocol !== 'https:' && !(host.protocol === 'http:' && host.origin === window.location.origin))
    throw new Error('地图安全代理地址不可用')
  if (host.username || host.password || host.search || host.hash || host.pathname !== '/_AMapService')
    throw new Error('地图安全代理地址不可用')
  const ready = await fetch(host.href + '/health', {
    cache: 'no-store', credentials: host.origin === window.location.origin ? 'same-origin' : 'omit'
  })
  if (ready.status !== 204) throw new Error('地图安全代理尚未接通')
  const hostWindow = window as AmapWindow
  hostWindow._AMapSecurityConfig = { serviceHost: host.href }
}

/** H5 only. The public Web JS key is not the server security code. */
export function createAmapBrowserLoader(publicKey: string, serviceHost = '') {
  const key = publicKey.trim()
  const loader = createBrowserSdkLoader<MobileMapSdk>({
    url: () => amapScriptUrl(key),
    readSdk: () => (window as AmapWindow).AMap,
    prepare: () => prepareAmapProxy(serviceHost),
    loadError: () => new Error('互动地图暂不可用')
  })
  return () => {
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return Promise.reject(new Error('地图尚未配置'))
    return loader()
  }
}

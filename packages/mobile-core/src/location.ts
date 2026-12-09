import { wgs84ToGcj02 } from './coordinates'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { getHarmonyApproximateLocation, harmonyApproximateLocationState, hasPreciseHarmonyLocation } from '@/uni_modules/mobile-pro-location'
// #endif

export interface LocationCoordinates {
  longitude: number
  latitude: number
  accuracyM?: number
}

export class LocationPermissionError extends Error {
  constructor(message = '定位权限未开启，请在小程序设置中允许位置信息') {
    super(message)
  }
}

export function toGcj02Location(coords: { longitude: number; latitude: number; accuracy: number }): LocationCoordinates {
  const [longitude, latitude] = wgs84ToGcj02(coords.longitude, coords.latitude)
  return { longitude, latitude, accuracyM: coords.accuracy }
}

function validSystemFix(longitude: number, latitude: number, accuracy: number) {
  return [longitude, latitude, accuracy].every(Number.isFinite)
    && Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90 && accuracy >= 0
}

/** Inject the host's installed Capacitor plugin; other apps need no new dependency. */
export async function captureCapacitorGcj02(plugin: {
  checkPermissions(): Promise<{ location: string; coarseLocation: string }>
  requestPermissions(options: { permissions: ['location'] }): Promise<{ location: string; coarseLocation: string }>
  getCurrentPosition(options: { enableHighAccuracy: boolean; timeout: number; maximumAge: number; enableLocationFallback: boolean }): Promise<{ coords: { longitude: number; latitude: number; accuracy: number } }>
}, { requirePrecise = false, timeout = 12000, maximumAge = 0 } = {}): Promise<LocationCoordinates> {
  let permission = await plugin.checkPermissions()
  const granted = () => permission.location === 'granted' || (!requirePrecise && permission.coarseLocation === 'granted')
  if (!granted() && ['prompt', 'prompt-with-rationale'].includes(permission.location))
    permission = await plugin.requestPermissions({ permissions: ['location'] })
  if (!granted()) {
    if (requirePrecise) throw new LocationPermissionError('请在系统设置中允许应用访问精确位置后重试')
    throw new Error('定位权限未开启，请在应用设置中允许访问位置后重试')
  }
  const { coords } = await plugin.getCurrentPosition({
    enableHighAccuracy: permission.location === 'granted', timeout,
    maximumAge, enableLocationFallback: true
  })
  if (!validSystemFix(coords.longitude, coords.latitude, coords.accuracy))
    throw new Error('暂时无法获取位置，请开启系统定位后重试')
  return toGcj02Location(coords)
}

export function captureBrowserGcj02(): Promise<LocationCoordinates> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('当前浏览器不支持定位，请使用手机系统浏览器打开'))
      return
    }
    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      reject(new Error('手机网页定位需要 HTTPS，请使用安全链接重新打开'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      position => resolve(toGcj02Location(position.coords)),
      error => {
        const messages: Record<number, string> = {
          1: '定位权限未开启，请在浏览器设置中允许访问位置',
          2: '暂时无法获取位置，请开启手机定位服务后重试',
          3: '定位超时，请移至开阔区域后重试'
        }
        reject(new Error(messages[error.code] || '定位失败，请稍后重试'))
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    )
  })
}

export function nativeLocationPermission(): 'granted' | 'denied' | 'prompt' | 'unavailable' {
  try {
    // #ifdef APP-HARMONY && VUE3-VAPOR
    const coarse = harmonyApproximateLocationState()
    if (coarse === 'granted' || coarse === 'prompt' || coarse === 'denied' || coarse === 'unavailable') return coarse
    // #endif
    const state = uni.getAppAuthorizeSetting().locationAuthorized
    if (state === 'authorized') return 'granted'
    if (state === 'denied') return 'denied'
    return state === 'not determined' ? 'prompt' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export function captureNativeGcj02({ requirePrecise = false, requestLocationService = false } = {}): Promise<LocationCoordinates & { address: unknown; reducedAccuracy?: boolean }> {
  let systemGps = false
  let geocode = true
  let hasPreciseLocation = () => uni.getAppAuthorizeSetting().locationAccuracy === 'full'
  // #ifdef APP && VUE3-VAPOR
  systemGps = true
  // #endif
  // #ifdef APP-HARMONY && VUE3-VAPOR
  // The system one-shot location API accepts approximate permission on its own.
  if (!requirePrecise) return getHarmonyApproximateLocation(requestLocationService).then(fix => {
    if (!validSystemFix(fix.longitude, fix.latitude, fix.accuracy))
      throw new Error('暂时无法获取有效坐标，请重新定位')
    return { ...toGcj02Location(fix), address: null, reducedAccuracy: fix.reducedAccuracy }
  })
  hasPreciseLocation = hasPreciseHarmonyLocation
  // #endif
  // #ifdef APP-ANDROID && VUE3-VAPOR
  // Android's system provider rejects reverse geocoding. Consumers can resolve the GCJ02 point.
  geocode = false
  // #endif
  return new Promise((resolve, reject) => {
    const locate = () => uni.getLocation({
      type: systemGps ? 'wgs84' : 'gcj02',
      geocode,
      isHighAccuracy: true,
      highAccuracyExpireTime: 12000,
      success({ longitude, latitude, accuracy, address }) {
        if (systemGps && !validSystemFix(longitude, latitude, accuracy)) {
          reject(new Error('暂时无法获取有效坐标，请重新定位'))
          return
        }
        if (systemGps && requirePrecise) {
          try {
            if (!hasPreciseLocation())
              throw new Error('请在系统设置中允许应用访问精确位置后重试')
          } catch (error) {
            reject(error)
            return
          }
        }
        const point = systemGps
          ? toGcj02Location({ longitude, latitude, accuracy })
          : { longitude, latitude, accuracyM: accuracy }
        resolve({ ...point, address })
      },
      fail(error) {
        const code = 'errCode' in error ? Number(error.errCode) : 0
        if (code === 1505800 || code === 1505005)
          reject(new Error('请在系统设置中允许应用访问精确位置后重试'))
        else if (code === 1505004 || /auth deny|authorize|permission|denied/i.test(error.errMsg || ''))
          reject(new Error('定位权限未开启，请在应用设置中允许访问位置后重试'))
        else if (code === 1505600 || /timeout/i.test(error.errMsg || ''))
          reject(new Error('定位超时，请到开阔处重试'))
        else reject(new Error('暂时无法获取位置，请开启系统定位后重试'))
      }
    })

    // #ifdef MP-WEIXIN
    uni.authorize({
      scope: 'scope.userLocation',
      success: locate,
      fail: () => reject(new LocationPermissionError())
    })
    // #endif

    // #ifndef MP-WEIXIN
    locate()
    // #endif
  })
}

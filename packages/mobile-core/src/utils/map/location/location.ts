import { LocationError } from './location-error'
import { runtimeFailure } from '../../errors/runtime-failure'
import { validCoordinates, wgs84ToGcj02 } from './coordinates'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { getHarmonyApproximateLocation, getHarmonyPreciseLocation, harmonyApproximateLocationState } from '@/uni_modules/mobile-pro-location'
// #endif

export interface LocationCoordinates {
  longitude: number
  latitude: number
  accuracyM?: number
}

export class LocationPermissionError extends LocationError {
  constructor(message = '定位权限未开启，请在小程序设置中允许位置信息') {
    super('LOCATION_DENIED', message)
  }
}

export function toGcj02Location(coords: { longitude: number; latitude: number; accuracy: number }): LocationCoordinates {
  const [longitude, latitude] = wgs84ToGcj02(coords.longitude, coords.latitude)
  return { longitude, latitude, accuracyM: coords.accuracy }
}

function validSystemFix(longitude: number, latitude: number, accuracy: number) {
  return validCoordinates(longitude, latitude) && Number.isFinite(accuracy) && accuracy >= 0
}

const weixinLocationMessages = {
  denied: '未获位置授权，可在微信设置中允许后重试',
  unavailable: '当前微信小程序暂不能使用此位置功能',
  cancelled: '已取消位置操作',
  timeout: '获取位置超时，请稍后重试',
  failed: '暂时无法获取有效位置，请稍后重试'
}

export class WeixinLocationError extends Error {
  constructor(readonly code: keyof typeof weixinLocationMessages) {
    super(weixinLocationMessages[code])
  }
}

type WeixinLocationCallbacks<T> = { success(result: T): void; fail(error: unknown): void }
type WeixinLocationFix = { longitude: number; latitude: number; accuracy: number }
type WeixinLocationApi = {
  getLocation?(options: WeixinLocationCallbacks<WeixinLocationFix> & {
    type: 'gcj02'; isHighAccuracy: boolean; highAccuracyExpireTime: number
  }): void
}
declare const wx: WeixinLocationApi

function weixinLocationApi(): WeixinLocationApi | undefined {
  // #ifdef MP-WEIXIN
  if (typeof wx !== 'undefined') return wx
  // #endif
  return undefined
}

function classifyWeixinLocationError(error: unknown): WeixinLocationError {
  const errMsg = error && typeof error === 'object' && 'errMsg' in error ? error.errMsg : undefined
  const message = typeof errMsg === 'string' ? errMsg : error instanceof Error ? error.message : ''
  if (/\bcancell?ed\b|\bcancel\b|取消/i.test(message)) return new WeixinLocationError('cancelled')
  // Missing platform approval or declaration is not a refusal by the user.
  if (/requiredPrivateInfos|privacy agreement|not (?:declared|supported|available|implemented)|(?:the\s+)?api (?:is\s+)?(?:not authorized|no permission)|scope\s+is\s+not\s+declared|接口(?:未开通|未声明|无权限)|未配置|不支持/i.test(message)) {
    return new WeixinLocationError('unavailable')
  }
  if (/auth(?:orize|orization)? (?:deny|denied)|(?:denied|deny) by user|permissions? (?:denied|not granted|is not authorized)|no (?:location )?permission|check (?:the )?location permission|privacy permission|(?:用户|系统)拒绝|未授权/i.test(message)) {
    return new WeixinLocationError('denied')
  }
  if (/timeout|timed? out|超时/i.test(message)) return new WeixinLocationError('timeout')
  return new WeixinLocationError('failed')
}

function requestWeixinLocation<T>(invoke: (callbacks: WeixinLocationCallbacks<T>) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const fail = (error: unknown) => reject(classifyWeixinLocationError(error))
    try { invoke({ success: resolve, fail }) }
    catch (error) { fail(error) }
  })
}

/** Capture one GCJ02 fix after the host has obtained consent. Never starts location updates. */
export async function captureWeixinGcj02(): Promise<LocationCoordinates> {
  const api = weixinLocationApi()
  const getLocation = api?.getLocation?.bind(api)
  if (!getLocation) throw new WeixinLocationError('unavailable')
  const fix = await requestWeixinLocation<WeixinLocationFix>(callbacks => getLocation({
    ...callbacks, type: 'gcj02', isHighAccuracy: true, highAccuracyExpireTime: 12000
  }))
  if (!fix || !validSystemFix(fix.longitude, fix.latitude, fix.accuracy)) throw new WeixinLocationError('failed')
  return { longitude: fix.longitude, latitude: fix.latitude, accuracyM: fix.accuracy }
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
    throw new LocationPermissionError('定位权限未开启，请在应用设置中允许访问位置后重试')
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
      reject(new LocationError('LOCATION_UNSUPPORTED', '当前浏览器不支持定位，请使用手机系统浏览器打开'))
      return
    }
    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      reject(new Error('手机网页定位需要 HTTPS，请使用安全链接重新打开'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      position => resolve(toGcj02Location(position.coords)),
      error => {
        if (error.code === 1) reject(new LocationPermissionError('定位权限未开启，请在浏览器设置中允许访问位置'))
        else if (error.code === 3) reject(new LocationError('LOCATION_TIMEOUT', '定位超时，请移至开阔区域后重试'))
        else reject(new LocationError('LOCATION_UNAVAILABLE', '暂时无法获取位置，请开启手机定位服务后重试'))
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    )
  })
}

// #ifdef APP-ANDROID && VUE3-VAPOR
// Some Android hosts also return denied before the first permission dialog.
// Remember a decision, never coordinates or a grant to use in place of the OS.
const locationDecisionKey = 'mobile-pro.android.location.decided'
let locationDecided = false
function rememberLocationDecision() {
  if (locationDecided) return
  locationDecided = true
  try { uni.setStorageSync(locationDecisionKey, '1') } catch { /* Session state still applies. */ }
}

function canAskForLocation() {
  if (locationDecided) return false
  try {
    locationDecided = uni.getStorageSync(locationDecisionKey) === '1'
    return !locationDecided
  } catch {
    // If history cannot be read, respect the reported denial.
    return false
  }
}
// #endif

export function nativeLocationPermission(): 'granted' | 'denied' | 'prompt' | 'unavailable' | 'service-off' {
  try {
    // #ifdef APP-HARMONY && VUE3-VAPOR
    const coarse = harmonyApproximateLocationState()
    if (coarse === 'granted' || coarse === 'prompt' || coarse === 'denied' || coarse === 'unavailable' || coarse === 'service-off') return coarse
    // #endif
    const state = uni.getAppAuthorizeSetting().locationAuthorized
    // #ifdef APP-ANDROID && VUE3-VAPOR
    if (state === 'authorized') rememberLocationDecision()
    if (state === 'denied' && canAskForLocation()) return 'prompt'
    // #endif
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
  // Request the appropriate system permissions together, only after the host invokes location.
  const requestHarmonyFix = requirePrecise ? getHarmonyPreciseLocation : getHarmonyApproximateLocation
  return requestHarmonyFix(requestLocationService).then(fix => {
    if (!validSystemFix(fix.longitude, fix.latitude, fix.accuracy))
      throw new Error('暂时无法获取有效坐标，请重新定位')
    if (requirePrecise && fix.reducedAccuracy)
      throw new LocationError('LOCATION_PRECISE_DENIED', '请在系统设置中允许应用访问精确位置后重试')
    return { ...toGcj02Location(fix), address: null, reducedAccuracy: fix.reducedAccuracy }
  }).catch(error => {
    if (!requirePrecise) throw error
    const code = error && typeof error === 'object' ? error.code : undefined
    if (code === 'LOCATION_PRECISE_DENIED') throw new LocationError('LOCATION_PRECISE_DENIED', '请在系统设置中允许应用访问精确位置后重试')
    if (code === 'LOCATION_DENIED') throw new LocationPermissionError('定位权限未开启，请在应用设置中允许访问位置后重试')
    if (code === 'LOCATION_SERVICE_OFF') throw new LocationError('LOCATION_SERVICE_OFF', '系统定位服务未开启，请开启后重试')
    if (code === 'LOCATION_UNAVAILABLE') throw new Error('暂时无法获取位置，请稍后重试')
    throw error
  })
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
        // #ifdef APP-ANDROID && VUE3-VAPOR
        rememberLocationDecision()
        // #endif
        if (systemGps && !validSystemFix(longitude, latitude, accuracy)) {
          reject(new Error('暂时无法获取有效坐标，请重新定位'))
          return
        }
        if (systemGps && requirePrecise) {
          try {
            if (!hasPreciseLocation())
              throw new LocationError('LOCATION_PRECISE_DENIED', '请在系统设置中允许应用访问精确位置后重试')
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
        const failure = runtimeFailure(error)
        // #ifdef APP-ANDROID && VUE3-VAPOR
        if (failure === 'permission' || failure === 'precision') rememberLocationDecision()
        // #endif
        if (failure === 'precision')
          reject(new LocationError('LOCATION_PRECISE_DENIED', '请在系统设置中允许应用访问精确位置后重试'))
        else if (failure === 'permission')
          reject(new LocationPermissionError('定位权限未开启，请在应用设置中允许访问位置后重试'))
        else if (failure === 'timeout')
          reject(new LocationError('LOCATION_TIMEOUT', '定位超时，请到开阔处重试'))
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

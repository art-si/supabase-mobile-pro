import { runtimeFailure } from '../errors/runtime-failure'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { openHarmonyDialScreen } from '@/uni_modules/mobile-pro-links'
// #endif

type DialResult = 'requested' | 'cancelled' | 'unavailable'
const isDialable = (number: string) => /^\+?\d{3,15}$/.test(number)

// 'requested' means only that a dial-screen launch was requested; never that a call connected.
export async function requestDialScreen(number: string): Promise<DialResult> {
  if (!isDialable(number)) return 'unavailable'
  try {
    // #ifdef H5
    window.location.href = 'tel:' + number
    return 'requested'
    // #endif
    // #ifdef APP-HARMONY && VUE3-VAPOR
    return await openHarmonyDialScreen(number) ? 'requested' : 'unavailable'
    // #endif
    // #ifndef H5 || APP-HARMONY
    return await new Promise<DialResult>(resolve => uni.makePhoneCall({
      phoneNumber: number,
      success: () => resolve('requested'),
      fail: error => resolve(runtimeFailure(error) === 'cancel' ? 'cancelled' : 'unavailable')
    }))
    // #endif
  } catch { /* Some devices have no dialer. */ }
  return 'unavailable'
}

export async function dialOrOfferCopy(number: string): Promise<void> {
  if (!isDialable(number)) return
  if (await requestDialScreen(number) !== 'unavailable') return
  uni.showModal({
    title: '未能打开拨号页', content: number, cancelText: '关闭', confirmText: '复制号码',
    success: result => {
      if (result.confirm) uni.setClipboardData({
        data: number,
        success: () => uni.showToast({ title: '号码已复制', icon: 'none' }),
        fail: () => uni.showToast({ title: '未能复制，请手动输入号码', icon: 'none' })
      })
    }
  })
}

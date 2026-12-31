import { onLaunch } from '@dcloudio/uni-app'
// #ifdef APP-ANDROID || APP-HARMONY
declare const __MOBILE_TMS_SC__: number[] | null
// #endif
// #ifdef APP-HARMONY
declare const __MOBILE_PRO_SC__: boolean
// #endif

// Call during App setup so the font is registered for pages and overlays in the native renderer.
export function useNativeIconFont() {
  onLaunch(() => {
    // #ifdef APP-ANDROID || APP-HARMONY
    // One local family per H5 weight avoids renderer-specific weight matching.
    if (typeof __MOBILE_TMS_SC__ !== 'undefined' && __MOBILE_TMS_SC__) {
      for (const weight of __MOBILE_TMS_SC__) {
        uni.loadFontFace({
          family: 'TmsSC' + weight,
          source: "url('/static/fonts/tms-sc-" + weight + ".ttf')",
          global: true
        })
      }
    }
    // #endif
    // #ifdef APP-HARMONY
    // ArkUI registers local faces by family. Use independent names because
    // this Vapor version does not select local files by desc.weight.
    if (typeof __MOBILE_PRO_SC__ !== 'undefined' && __MOBILE_PRO_SC__) {
      for (const weight of [400, 500, 700]) {
        uni.loadFontFace({
          family: 'ProSC' + weight,
          source: "url('/static/fonts/pro-sc-" + weight + ".ttf')",
          global: true
        })
      }
    }
    // #endif
    uni.loadFontFace({
      family: 'Mobile Pro Icons',
      source: "url('/static/fonts/mobile-pro-icons.ttf')",
      global: true
    })
    uni.loadFontFace({
      family: 'wd-icons',
      source: "url('/static/fonts/wd-icons.ttf')",
      global: true
    })
  })
}

import { onLaunch } from '@dcloudio/uni-app'
// #ifdef APP-HARMONY
declare const __MOBILE_PRO_SC__: boolean
// #endif

// Call during App setup so the font is registered for pages and overlays in the native renderer.
export function useNativeIconFont() {
  onLaunch(() => {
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

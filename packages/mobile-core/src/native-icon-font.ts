import { onLaunch } from '@dcloudio/uni-app'

// Call during App setup so the font is registered for pages and overlays in the native renderer.
export function useNativeIconFont() {
  onLaunch(() => {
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

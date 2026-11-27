import { onMounted, onUnmounted, shallowRef, type InjectionKey, type ShallowRef } from 'vue'

export const systemInsetsKey: InjectionKey<ShallowRef<Record<string, string>>> = Symbol('mobile-system-insets')

let readNativeTextStyles: (() => Record<string, string>) | undefined

export function setNativeTextStyles(reader: () => Record<string, string>) {
  readNativeTextStyles = reader
}

function getWindowInfo() {
  return typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
}

function getSafeTop({ statusBarHeight, safeArea, safeAreaInsets }: ReturnType<typeof getWindowInfo>) {
  return Math.max(statusBarHeight || 0, safeAreaInsets?.top ?? safeArea?.top ?? 0)
}

export function getCapsuleClearance(top = getSafeTop(getWindowInfo())) {
  // #ifdef MP-WEIXIN
  try {
    const capsule = uni.getMenuButtonBoundingClientRect()
    if (capsule.height > 0 && capsule.bottom > top) {
      return capsule.bottom + Math.max(4, capsule.top - top)
    }
  } catch {
    // Some WeChat versions return no menu rectangle during the first render.
  }
  // #endif
  return top + 48
}

function nativeInsets(): Record<string, string> {
  const styles: Record<string, string> = readNativeTextStyles?.() ?? {}
  // #ifdef MP-WEIXIN || APP-PLUS || APP
  const windowInfo = getWindowInfo()
  // #ifdef APP && VUE3-VAPOR
  if (windowInfo.windowWidth > 0) styles['--mobile-window-width'] = `${windowInfo.windowWidth}px`
  if (windowInfo.windowHeight > 0) styles['--mobile-window-height'] = `${windowInfo.windowHeight}px`
  // #endif
  const { screenHeight, screenWidth, safeArea, safeAreaInsets } = windowInfo
  const top = getSafeTop(windowInfo)
  const bottom = Math.max(0, safeAreaInsets?.bottom ?? (safeArea ? screenHeight - safeArea.bottom : 0))
  const left = Math.max(0, safeAreaInsets?.left ?? safeArea?.left ?? 0)
  const right = Math.max(0, safeAreaInsets?.right ?? (safeArea ? screenWidth - safeArea.right : 0))
  // #ifdef APP && VUE3-VAPOR
  const pageInset = Math.min(24, Math.max(16, (windowInfo.windowWidth || screenWidth) * 0.04))
  styles['--mobile-page-inset-left'] = Math.max(left, pageInset) + 'px'
  styles['--mobile-page-inset-right'] = Math.max(right, pageInset) + 'px'
  // #endif
  for (const [side, inset] of Object.entries({ top, bottom, left, right })) {
    // #ifdef APP && VUE3-VAPOR
    styles[`--mobile-safe-${side}`] = `${inset}px`
    // #endif
    // #ifndef APP && VUE3-VAPOR
    styles[`--mobile-safe-${side}`] = `max(${inset}px, env(safe-area-inset-${side}, 0px))`
    // #endif
  }
  // #endif

  // #ifdef MP-WEIXIN
  const host = uni.getAppBaseInfo?.() as { fontSizeScaleFactor?: number; fontSizeSetting?: number } | undefined
  const scale = Number(host?.fontSizeScaleFactor) || Number(host?.fontSizeSetting) / 16
  if (Number.isFinite(scale) && scale > 0) styles['--mobile-text-scale'] = String(scale)
  styles['--mobile-capsule-top'] = `${getCapsuleClearance(top)}px`
  // #endif
  return styles
}

export function useSystemInsets() {
  const styles = shallowRef(nativeInsets())
  // #ifdef MP-WEIXIN || APP-PLUS || APP
  const refresh = () => { styles.value = nativeInsets() }
  onMounted(() => {
    refresh()
    uni.onWindowResize?.(refresh)
    if (readNativeTextStyles) uni.onAppShow?.(refresh)
  })
  onUnmounted(() => {
    uni.offWindowResize?.(refresh)
    if (readNativeTextStyles) uni.offAppShow?.(refresh)
  })
  // #endif
  return styles
}

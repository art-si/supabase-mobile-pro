import { onMounted, onUnmounted, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
// #ifdef APP-ANDROID && VUE3-VAPOR
import { readSystemTop } from '../../utils/glass/render/glass-bridge'
// #endif
// #ifdef MP-WEIXIN
import { weixinCapsuleLayout } from '../../utils/platform/weixin-capsule'
// #endif
// #ifdef APP && VUE3-VAPOR
import { computed, getCurrentInstance, inject } from 'vue'
import { onReady, onResize, onShow } from '@dcloudio/uni-app'

const pageRefreshers = new WeakMap<object, Set<() => void>>()

function useNativeWindowRefresh(refresh: () => void) {
  const page = getCurrentInstance()?.root
  if (!page) return
  let listeners = pageRefreshers.get(page)
  if (!listeners) {
    const group = new Set<() => void>()
    pageRefreshers.set(page, group)
    const update = () => { for (const listener of group) listener() }
    onReady(update, page)
    onResize(update, page)
    onShow(update, page)
    listeners = group
  }
  const group = listeners
  group.add(refresh)
  onUnmounted(() => { group.delete(refresh) })
}
// #endif

export const systemInsetsKey: InjectionKey<ShallowRef<Record<string, string>>> = Symbol('mobile-system-insets')

// A local weight on a button or form also sets its own native face. Give a
// user-selected reading font priority on the label alone. Removing the inline
// style restores the closest weight-specific face, including section overrides.
export function useNativeLabelFont() {
  // #ifdef APP && VUE3-VAPOR
  const palette = inject(systemInsetsKey, null)
  return computed(() => {
    const fontFamily = palette?.value['--mobile-display-family']
    return fontFamily ? { fontFamily } : undefined
  })
  // #endif
}

let readNativeTextStyles: ((windowWidth?: number) => Record<string, string>) | undefined
const insetRefreshers = new Set<() => void>()

export function setNativeTextStyles(reader: (windowWidth?: number) => Record<string, string>) {
  readNativeTextStyles = reader
}

export function refreshSystemInsets() {
  for (const refresh of insetRefreshers) refresh()
}

export function getWindowInfo() {
  return typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
}

export function getSafeTop(windowInfo = getWindowInfo()) {
  // #ifdef APP-ANDROID && VUE3-VAPOR
  // Only an edge-to-edge page can use the system window's coordinates.
  // Embedded views and hosts without this plugin keep the SDK measurement.
  if (windowInfo.screenHeight > 0 && windowInfo.windowHeight === windowInfo.screenHeight) {
    try {
      const measured = readSystemTop()
      if (Number.isFinite(measured) && measured > 0 && measured < windowInfo.screenHeight) return measured
    } catch { /* A previously packaged host may not expose the method yet. */ }
  }
  // #endif
  const { statusBarHeight, safeArea, safeAreaInsets } = windowInfo
  return Math.max(statusBarHeight || 0, safeAreaInsets?.top ?? safeArea?.top ?? 0)
}

// #ifdef MP-WEIXIN
function measureCapsule(top: number, width: number) {
  try {
    return weixinCapsuleLayout(top, width, uni.getMenuButtonBoundingClientRect())
  } catch {
    // WeChat may not have positioned its menu during the initial render.
    return weixinCapsuleLayout(top, width)
  }
}
// #endif

export function getCapsuleClearance(top = getSafeTop()) {
  // #ifdef MP-WEIXIN
  return measureCapsule(top, 0).clearance
  // #endif
  // #ifndef MP-WEIXIN
  return top + 48
  // #endif
}

function nativeInsets(): Record<string, string> {
  let windowWidth: number | undefined
  // #ifdef MP-WEIXIN || APP-PLUS || APP
  const windowInfo = getWindowInfo()
  windowWidth = windowInfo.windowWidth || windowInfo.screenWidth
  // #endif
  const styles: Record<string, string> = readNativeTextStyles?.(windowWidth) ?? {}
  const inputSize = Number.parseFloat(styles['--mobile-type-input'] || '')
  if (Number.isFinite(inputSize)) {
    styles['--mobile-control-content-height'] = `${inputSize * 1.45 + 16}px`
    styles['--mobile-multiline-content-height'] = `${Math.round((inputSize * 4.2 + 22) * 100) / 100}px`
  }
  // #ifdef MP-WEIXIN || APP-PLUS || APP
  // #ifdef APP && VUE3-VAPOR
  if (windowInfo.windowWidth > 0) styles['--mobile-window-width'] = `${windowInfo.windowWidth}px`
  if (windowInfo.windowHeight > 0) styles['--mobile-window-height'] = `${windowInfo.windowHeight}px`
  const nameSize = Number.parseFloat(styles['--mobile-type-name'] || '')
  if (Number.isFinite(nameSize) && nameSize > 0) {
    styles['--mobile-segmented-option-basis'] = Math.max(48, nameSize * 3.55) + 'px'
  }
  // #endif
  const { screenHeight, screenWidth, safeArea, safeAreaInsets } = windowInfo
  const top = getSafeTop(windowInfo)
  const bottom = Math.max(0, safeAreaInsets?.bottom ?? (safeArea ? screenHeight - safeArea.bottom : 0))
  const left = Math.max(0, safeAreaInsets?.left ?? safeArea?.left ?? 0)
  const right = Math.max(0, safeAreaInsets?.right ?? (safeArea ? screenWidth - safeArea.right : 0))
  // Equivalent to the workbench's 8svh / 4svh rhythm. The mini program
  // capsule occupies part of the header. Only add clearance in excess of it.
  const height = windowInfo.windowHeight || screenHeight
  const loginTop = top + Math.min(88, Math.max(24, height * .08))
  styles['--mobile-login-top'] = loginTop + 'px'
  styles['--mobile-login-block-gap'] = Math.min(40, Math.max(20, height * .04)) + 'px'
  // #ifdef APP && VUE3-VAPOR
  const pageInset = Math.min(24, Math.max(16, (windowInfo.windowWidth || screenWidth) * 0.04))
  styles['--mobile-page-inset-left'] = Math.max(left, pageInset) + 'px'
  styles['--mobile-page-inset-right'] = Math.max(right, pageInset) + 'px'
  // Match the web directory's short portrait layout after system bars.
  const usableHeight = (windowInfo.windowHeight || screenHeight) - top - bottom
  if (usableHeight <= 792 && usableHeight > (windowWidth || screenWidth)) {
    styles['--mobile-directory-icon-size'] = '36px'
    styles['--mobile-directory-tile-padding'] = '2px'
    styles['--mobile-directory-tile-min'] = '80px'
    styles['--mobile-directory-row-gap'] = '0px'
    styles['--mobile-directory-caption-gap'] = '1px'
  }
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
  // Desktop DevTools can mix simulator zoom with the host font measurement.
  // Use the same reference size as H5 for simulator layout QA, but keep explicit
  // system font sizing on physical devices.
  const platform = uni.getDeviceInfo?.().platform
  const fontSize = Number(host?.fontSizeSetting)
  const scale = platform === 'devtools' ? 1
    : Number.isFinite(fontSize) && fontSize > 0
      ? fontSize / 16
      : Number(host?.fontSizeScaleFactor)
  if (Number.isFinite(scale) && scale > 0) styles['--mobile-text-scale'] = String(scale)
  const capsule = measureCapsule(top, windowWidth || 0)
  styles['--mobile-capsule-top'] = capsule.clearance + 'px'
  if (capsule.rowTop != null && capsule.endInset != null) {
    styles['--mobile-capsule-row-top'] = capsule.rowTop + 'px'
    styles['--mobile-capsule-end'] = capsule.endInset + 'px'
  }
  styles['--mobile-login-top'] = Math.max(loginTop, capsule.clearance + 12) + 'px'
  // #endif
  return styles
}

export function useSystemInsets() {
  const styles = shallowRef(nativeInsets())
  // #ifdef MP-WEIXIN || APP-PLUS || APP
  const refresh = () => { styles.value = nativeInsets() }
  // #ifdef APP && VUE3-VAPOR
  useNativeWindowRefresh(refresh)
  // #endif
  onMounted(() => {
    refresh()
    insetRefreshers.add(refresh)
    // #ifndef APP && VUE3-VAPOR
    uni.onWindowResize?.(refresh)
    // #endif
  })
  onUnmounted(() => {
    insetRefreshers.delete(refresh)
    // #ifndef APP && VUE3-VAPOR
    uni.offWindowResize?.(refresh)
    // #endif
  })
  // #endif
  return styles
}

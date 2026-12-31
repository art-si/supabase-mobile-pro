// Classic and x Mini Programs expose host theme changes under different API names.
interface ThemeRuntime {
  getDeviceInfo(): { osTheme?: string }
  onOsThemeChange(listener: () => void): number
  onHostThemeChange?: (listener: () => void) => number
}

export function systemIsDark(): boolean {
  // #ifdef H5
  return window.matchMedia('(prefers-color-scheme: dark)').matches
  // #endif
  // #ifdef APP && VUE3-VAPOR
  return (uni as unknown as ThemeRuntime).getDeviceInfo().osTheme === 'dark'
  // #endif
  // #ifndef H5
  const host = uni.getAppBaseInfo() as { hostTheme?: string; theme?: string }
  return (host.hostTheme ?? host.theme) === 'dark'
  // #endif
}

export function watchSystemTheme(refresh: () => void): void {
  // #ifdef H5
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh)
  return
  // #endif
  // #ifdef APP && VUE3-VAPOR
  const native = uni as unknown as ThemeRuntime
  native.onOsThemeChange(refresh)
  return
  // #endif
  // #ifndef H5
  const host = uni as unknown as ThemeRuntime
  if (typeof host.onHostThemeChange === 'function') host.onHostThemeChange?.(refresh)
  else uni.onThemeChange(refresh)
  // #endif
}

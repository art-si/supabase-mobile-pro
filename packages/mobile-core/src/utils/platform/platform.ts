export function isAndroidApp(): boolean {
  // #ifdef H5
  if (typeof window !== 'undefined') {
    const runtime = window as Window & { Capacitor?: { getPlatform?: () => string } }
    return runtime.Capacitor?.getPlatform?.() === 'android'
  }
  // #endif
  return false
}

// Embedded pages delegate to their parent. Only a top-level H5 host can
// supply these optional plugins. A standalone browser needs no native SDK.
export function androidHostPlugin<T>(name: string): T | undefined {
  // #ifdef H5
  if (isAndroidApp() && window.self === window.top) {
    const host = (window as Window & {
      Capacitor?: {
        isPluginAvailable?(name: string): boolean
        Plugins?: Record<string, T>
        registerPlugin?(name: string): T
      }
    }).Capacitor
    if (host?.isPluginAvailable?.(name) === false) return
    return host?.Plugins?.[name] ?? host?.registerPlugin?.(name)
  }
  // #endif
  return undefined
}

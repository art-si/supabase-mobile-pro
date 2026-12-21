import { bindGlass as bindNativeGlass } from './glass-bridge'

// A custom playground or an older host may lack the Android UTS registration.
// Keep the material spring alive and avoid another exception on every frame.
let available = true
export function bindGlass(bar: string, lens: string, enabled: boolean): number {
  if (available) {
    try {
      return bindNativeGlass(bar, lens, enabled)
    } catch (error) {
      available = false
      console.warn('[mobile-core] Native glass unavailable, using material fallback', error)
    }
  }
  return 1
}

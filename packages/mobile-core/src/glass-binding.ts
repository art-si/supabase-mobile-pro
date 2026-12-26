import { bindGlass as bindNativeGlass, updateGlassDock } from './glass-bridge'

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

// Hosts can have the previous glass plugin installed. A missing dock
// shader must not disable that plugin's switches or reduced-motion probe.
let dockAvailable = true
export function paintGlassDock(id: string, width: number, center: number, w: number, h: number,
  up: number, zoom: number, dark: boolean, size = 0, railHeight = 0, page = 0, track = 0): number {
  if (dockAvailable) {
    try {
      return updateGlassDock(id, width, center, w, h, up, zoom, dark ? 1 : 0, size, railHeight, page, track)
    } catch (error) {
      dockAvailable = false
      console.warn('[mobile-core] Native dock shader unavailable', error)
    }
  }
  return -1
}

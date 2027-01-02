import { isHarmonyMotionReduced } from '../../platform/harmony-visual-bridge'

// Replaced by the Android UTS export only in consumers opting into nativeGlass.
export function readSystemTop(): number {
  return -1
}

export function releaseGlassSheetEditor(_sheet: string, _workspace: string): number {
  return -1
}

export function updateGlassRim(_host: string, _width: number, _height: number, _layers: string): number {
  return -1
}

export function bindGlass(_bar: string, _lens: string, _enabled: boolean): number {
  return isHarmonyMotionReduced() ? 0 : 1
}

// Negative means the cross-platform wave layer should draw by itself.
export function updateGlassWave(_host: string, ..._frame: number[]): number {
  return isHarmonyMotionReduced() ? 0 : -1
}

export function readTabSlide(_ticket: number): number {
  return -1
}

export function updateTabSlide(_host: string, _previous: string, _next: string, ..._frame: (number | boolean | string)[]): number {
  return -1
}

export function updateGlassDock(_host: string, ..._frame: (number | string)[]): number {
  return -1
}

export function updateGlassCard(_host: string, ..._frame: number[]): number {
  return -1
}

export function updateGlassCheck(_host: string, ..._frame: number[]): number {
  return -1
}

export function updateGlassBadge(_host: string, _label: string, _paint: number, _ink: number, _dot: number,
  _tint: number, _phase: number, _still: boolean): number {
  return -1
}

export function updateGlassInput(_host: string, _pull: number, _softness: number, _cross: number, _style: number, _dark: boolean): number {
  return -1
}

export function updateGlassWash(_host: string, _width: number, _height: number, _base: number, _layers: string): number {
  return -1
}

export function updateGlassDockShadow(_host: string, _rail: string, _enabled: boolean, _dark: boolean): number {
  return 0
}

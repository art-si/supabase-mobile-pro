// Replaced by the Android UTS export only in consumers opting into nativeGlass.
export function bindGlass(_bar: string, _lens: string, _enabled: boolean): number {
  return 1
}

// Negative means the cross-platform wave layer should draw by itself.
export function updateGlassWave(_host: string, ..._frame: number[]): number {
  return -1
}

// Replaced by the Android UTS export only in consumers opting into nativeGlass.
export function bindGlass(_bar: string, _lens: string, _enabled: boolean): number {
  return 1
}

// Negative means the cross-platform wave layer should draw by itself.
export function updateGlassWave(_host: string, ..._frame: number[]): number {
  return -1
}

export function updateGlassDock(_host: string, ..._frame: number[]): number {
  return -1
}

export function updateGlassWash(_host: string, _width: number, _height: number, _base: number, _layers: string): number {
  return -1
}

export function updateGlassDockShadow(_host: string, _rail: string, _enabled: boolean, _dark: boolean): number {
  return 0
}

// Replaced by the AMap UTS export when staging the Android native provider.
// An empty result means this view has no usable projection.
export function projectMobileMap(_id: string, _inverse: boolean, _first: number, _second: number): Promise<string> {
  return Promise.resolve('')
}

export function setMobileMapPitch(_id: string, _tilted: boolean): void {}

export function recenterMobileMap(_id: string, _longitude: number, _latitude: number): boolean { return false }

export function fitMobileMapZoom(_id: string, _requested: number, _longitude: number, _latitude: number): void {}

declare module '@/uni_modules/mobile-pro-location' {
  export function harmonyApproximateLocationState(): string
  export function hasPreciseHarmonyLocation(): boolean
  export function getHarmonyApproximateLocation(requestLocationService: boolean): Promise<{ longitude: number; latitude: number; accuracy: number; reducedAccuracy: boolean }>
  export function getHarmonyPreciseLocation(requestLocationService: boolean): Promise<{ longitude: number; latitude: number; accuracy: number; reducedAccuracy: boolean }>
}

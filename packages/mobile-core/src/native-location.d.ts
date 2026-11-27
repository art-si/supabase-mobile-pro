declare module '@/uni_modules/mobile-pro-location' {
  export function harmonyApproximateLocationState(): string
  export function hasPreciseHarmonyLocation(): boolean
  export function getHarmonyApproximateLocation(): Promise<{ longitude: number; latitude: number; accuracy: number; reducedAccuracy: boolean }>
}

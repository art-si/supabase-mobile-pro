declare module '@/uni_modules/mobile-pro-links' {
  export function openDeviceLink(url: string): Promise<boolean>
  /** Only present in app-harmony. */
  export function openHarmonyDialScreen(number: string): Promise<boolean>
}

declare module '@/uni_modules/mobile-pro-links' {
  export function openDeviceLink(url: string): Promise<boolean>
  /** Only present in app-harmony. */
  export function openHarmonyDialScreen(number: string): Promise<boolean>
  /** Opens the policy linked to the app by AppGallery Connect on app-harmony. */
  export function openHarmonyHostedPrivacyPolicy(): Promise<boolean>
  export function createHarmonyPKCE(): string[]
}

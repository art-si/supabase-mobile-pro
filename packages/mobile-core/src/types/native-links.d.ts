declare module '@/uni_modules/mobile-pro-links' {
  export function openDeviceLink(url: string): Promise<boolean>
  /** Android and HarmonyOS only. Success means the OS accepted the launch request. */
  export function openModuleLink(bundle: string, uri: string): Promise<boolean>
  /** Only present in app-android. */
  export function createAndroidPKCE(): string[]
  /** Only present in app-harmony. */
  export function openHarmonyDialScreen(number: string): Promise<boolean>
  export function getHarmonyPrivacyStatement(): string
  export function openHarmonyMapDestination(latitude: number, longitude: number, name: string, route: boolean): Promise<boolean>
  /** Opens the policy linked to the app by AppGallery Connect on app-harmony. */
  export function openHarmonyHostedPrivacyPolicy(): Promise<boolean>
  export function createHarmonyPKCE(): string[]
}

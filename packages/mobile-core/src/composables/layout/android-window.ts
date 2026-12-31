// #ifdef H5
import { watch } from 'vue'
import { useAppearancePreference } from '../appearance/appearance-preference'
import { androidHostPlugin } from '../../utils/platform/platform'

export function useAndroidWindowTheme() {
  const windowTheme = androidHostPlugin<{ apply(options: { dark: boolean }): Promise<void> }>('MobileWindowTheme')
  if (!windowTheme) return
  const bars = androidHostPlugin<{ setStyle(options: { style: 'DARK' | 'LIGHT' }): Promise<void> }>('SystemBars')

  watch(useAppearancePreference().isDark, async dark => {
    try {
      // SystemBars reads android:windowBackground again when it changes icon style.
      await windowTheme.apply({ dark })
      await bars?.setStyle({ style: dark ? 'DARK' : 'LIGHT' })
    } catch {
      console.warn('无法更新 Android 系统栏外观')
    }
  }, { immediate: true })
}
// #endif

// #ifdef H5
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { watch } from 'vue'
import { useAppearancePreference } from './appearance-preference'

const windowTheme = registerPlugin<{ apply(options: { dark: boolean }): Promise<void> }>('MobileWindowTheme')

export function useAndroidWindowTheme() {
  // Embedded pages must leave the surrounding workspace's system bars alone.
  if (window.self !== window.top || Capacitor.getPlatform() !== 'android'
    || !Capacitor.isPluginAvailable('MobileWindowTheme')) return

  watch(useAppearancePreference().isDark, async dark => {
    try {
      // SystemBars reads android:windowBackground again when it changes icon style.
      await windowTheme.apply({ dark })
      await SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
    } catch {
      console.warn('无法更新 Android 系统栏外观')
    }
  }, { immediate: true })
}
// #endif

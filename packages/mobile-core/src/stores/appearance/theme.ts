import { computed } from 'vue'
import { defineStore } from 'pinia'

import { accountAppearance, THEME_PRESETS, productPreset, workspacePreset, type ThemePresetId } from './theme-presets'
export { THEME_PRESETS, workspacePreset, type ThemePresetId } from './theme-presets'

export type MobileStatusTone = 'blue' | 'green' | 'orange' | 'red' | 'gray'

// Uni's native confirmation dialogs take a color value, matching the red-strong token.
export const MOBILE_DANGER_COLOR = '#c52228'

export function themePreset(id: unknown) {
  return THEME_PRESETS.find(preset => preset.id === id) ?? THEME_PRESETS[0]
}

function savedPreset(storageKey: string, fallback: ThemePresetId): ThemePresetId {
  try {
    const value: unknown = uni.getStorageSync(storageKey)
    return THEME_PRESETS.find((preset) => preset.id === value)?.id ?? fallback
  } catch {
    return fallback
  }
}

export function createThemeStore(storageKey: string, defaultPresetId: ThemePresetId = 'indigo') {
  const defaultPreset = themePreset(defaultPresetId)
  return defineStore('theme', {
    state: () => ({ localPreset: savedPreset(storageKey, defaultPreset.id) }),
    getters: {
      preset: (state): ThemePresetId => workspacePreset.value ?? productPreset.value ?? (accountAppearance.value ? defaultPreset.id : state.localPreset),
      // Native map polylines need a hex color.
      mapColor(): string { return themePreset(this.preset).color }
    },
    actions: {
      selectPreset(preset: ThemePresetId): boolean {
        if (workspacePreset.value) {
          workspacePreset.value = preset
          return true
        }
        // The picker stores the portable preset colour with the account.
        if (accountAppearance.value) return true
        this.localPreset = preset
        try {
          uni.setStorageSync(storageKey, preset)
          return true
        } catch {
          return false
        }
      }
    }
  })
}

export function createUsePageTheme<Theme extends { preset: ThemePresetId }>(
  useThemeStore: () => Theme,
  prefix: string
) {
  return function usePageTheme() {
    const theme = useThemeStore()
    return {
      theme,
      themeName: computed(() => `${prefix}-${theme.preset}`)
    }
  }
}

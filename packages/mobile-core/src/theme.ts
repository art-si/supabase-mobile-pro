import { computed } from 'vue'
import { defineStore } from 'pinia'

export const THEME_PRESETS = [
  { id: 'indigo', name: '经典靛蓝', description: '沉稳清晰', color: '#5145bf' },
  { id: 'ocean', name: '海洋蓝', description: '明快可靠', color: '#0066cc' },
  { id: 'forest', name: '青松绿', description: '平和专注', color: '#127464' }
] as const

export type ThemePresetId = (typeof THEME_PRESETS)[number]['id']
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
    state: () => ({ preset: savedPreset(storageKey, defaultPreset.id) }),
    getters: {
      // Native map polylines need a hex color.
      mapColor: (state) => THEME_PRESETS.find((preset) => preset.id === state.preset)?.color ?? defaultPreset.color
    },
    actions: {
      selectPreset(preset: ThemePresetId): boolean {
        this.preset = preset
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

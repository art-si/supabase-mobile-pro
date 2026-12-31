import { ref } from 'vue'

export const THEME_PRESETS = [
  { id: 'indigo', name: '经典靛蓝', description: '沉稳清晰', color: '#5145bf' },
  { id: 'ocean', name: '海洋蓝', description: '明快可靠', color: '#0066cc' },
  { id: 'forest', name: '青松绿', description: '平和专注', color: '#127464' }
] as const

export type ThemePresetId = (typeof THEME_PRESETS)[number]['id']
// A child WebView has its own JS realm. The overlay dies with that launch.
export const workspacePreset = ref<ThemePresetId>()
// A product colour is portable even if a branded app uses different preset IDs.
export const accountAppearance = ref(false)
export const productPreset = ref<ThemePresetId>()

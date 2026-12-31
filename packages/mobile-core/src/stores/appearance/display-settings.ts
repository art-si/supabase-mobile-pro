import { computed, inject, reactive } from 'vue'
import { showMobileNotice } from '../../utils/layout/notice-host'
import { THEME_PRESETS, type ThemePresetId } from './theme-presets'

export const displayChoices = {
  black: ['标准', '纯黑'],
  style: ['鲜明', '染色', '柔和', '单色'],
  dock: ['悬浮', '固定'],
  motion: ['滑动', '淡入'],
  glass: ['无', '标准', '极致'],
  icons: ['线框', '填充'],
  font: ['系统默认', '衬线体', '等宽体'],
} as const
export type AppearancePreset = { id: string; name: string; color: string; description: string; seed?: string }
export type DisplayChoice = keyof typeof displayChoices
export type DisplaySettings = Record<DisplayChoice, string> & { scale: number; color: string; presetColor: string }
export const defaults: DisplaySettings = {
  black: '标准', style: '鲜明', dock: '悬浮', motion: '滑动', glass: '标准',
  icons: '线框', font: '系统默认', scale: 0, color: '', presetColor: ''
}
export function normalizeDisplay(input: unknown): DisplaySettings {
  const next = { ...defaults }
  if (!input || typeof input !== 'object') return next
  const data = input as Record<string, unknown>
  for (const key of Object.keys(displayChoices) as DisplayChoice[]) {
    const value = data[key]
    if (typeof value === 'string' && displayChoices[key].some(item => item === value)) next[key] = value
  }
  const scale = data.scale
  if (typeof scale === 'number' && scale >= 80 && scale <= 140 && scale % 5 === 0) next.scale = scale
  if (typeof data.color === 'string' && /^#[a-f0-9]{6}$/i.test(data.color)) next.color = data.color
  if (typeof data.presetColor === 'string' && /^#[a-f0-9]{6}$/i.test(data.presetColor)) next.presetColor = data.presetColor
  return next
}

function createDisplay(storage: string) {
  let cached: unknown
  try { cached = uni.getStorageSync(storage) } catch { /* Defaults work offline. */ }
  const settings = reactive(normalizeDisplay(cached))
  const listeners = new Set<(changes: Partial<DisplaySettings>) => void>()
  function onEdit(listener: (changes: Partial<DisplaySettings>) => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  let inherited = false
  let hosted = false
  function inherit(value: unknown, inFrame = false) {
    inherited = true
    hosted = inFrame
    Object.assign(settings, normalizeDisplay(value))
  }
  function update(changes: Partial<DisplaySettings>) {
    const next = normalizeDisplay({ ...settings, ...changes })
    Object.assign(settings, next)
    // Only explicit edits leave this instance. Replaying another view's
    // snapshot must not write it back or turn it into an independent edit.
    listeners.forEach(listener => listener(changes))
    if (inherited) return
    try { uni.setStorageSync(storage, { ...settings }) }
    catch { showMobileNotice({ title: '本次已应用，未保存到设备', kind: 'error' }) }
  }
  return { settings, update, inherit, onEdit, get hosted() { return hosted } }
}

const instances = new Map<string, ReturnType<typeof createDisplay>>()
export function useControlGlass() {
  const available = inject('mobile-glass-controls', false)
  const display = useDisplaySettings()
  return computed(() => available && display?.settings.glass !== '无')
}

export function useDisplaySettings() {
  const key = inject('mobile-display-storage', '')
  if (!key) return
  return displayForStorage(key)
}

export function displayForStorage(key: string) {
  const existing = instances.get(key)
  if (existing) return existing
  const state = createDisplay(key)
  instances.set(key, state)
  return state
}

// Resolve opaque colors before binding. Vapor cannot resolve nested CSS aliases.
function blend(a: string, b: string, ratio: number) {
  return '#' + [1, 3, 5].map(i => {
    const x = parseInt(a.slice(i, i + 2), 16)
    const y = parseInt(b.slice(i, i + 2), 16)
    return Math.round(x * ratio + y * (1 - ratio)).toString(16).padStart(2, '0')
  }).join('')
}

export function compactTypeTokens(scale: number, account: boolean) {
  const sizes = { title: 18, subtitle: account ? 19 : 16, heading: 15,
    body: account ? 16 : 14, name: 14, label: 13, action: 14, value: account ? 21 : 18 }
  const tokens: Record<string, string> = {}
  for (const [role, size] of Object.entries(sizes)) {
    tokens['--mobile-type-' + role] = Math.max(12, Math.round(size * scale / 100)) + 'px'
  }
  tokens['--mobile-header-title-size'] = tokens['--mobile-type-title']
  tokens['--mobile-identity-name-size'] = tokens['--mobile-type-subtitle']
  tokens['--mobile-list-label-size'] = tokens['--mobile-type-body']
  tokens['--mobile-list-detail-size'] = tokens['--mobile-type-name']
  return tokens
}

export function displayTokens(s: DisplaySettings, preset: ThemePresetId, dark: boolean, account: boolean) {
  return displayPalette(s, THEME_PRESETS.find(item => item.id === preset)?.color || '#127464', dark, account)
}

function luminance(hex: string) {
  return [1, 3, 5].reduce((sum, offset, i) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return sum + [0.2126, 0.7152, 0.0722][i] * (channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
  }, 0)
}

export function swatchInk(hex: string) {
  return luminance(hex) > .179 ? '#000000' : '#ffffff'
}

// Consumers can supply their own seed without registering it as a workspace theme.
export function displayPalette(s: DisplaySettings, brand: string, dark: boolean, account: boolean) {
  const seed = s.color || s.presetColor || brand
  const ink = dark ? '#f3f7ff' : '#142033'
  const base = dark ? '#0c1018' : '#fbfcff'
  const pure = dark && s.black === '纯黑'
  const mono = s.style === '单色'
  const tint = mono ? ink : seed
  const amount = s.style === '染色' ? .08 : s.style === '柔和' ? .016 : .035
  const canvas = pure ? '#000000' : blend(tint, base, amount)
  const surface = dark ? blend(tint, pure ? '#121214' : '#1b202b', .05) : '#ffffff'
  let accent = mono ? ink : dark ? blend(seed, '#ffffff', .46) : seed
  if (s.style === '柔和') accent = blend(accent, ink, .78)
  // A label can sit on the page, a raised group, or the tinted selection.
  const selection = () => blend(accent, surface, dark ? .14 : .09)
  let soft = selection()
  for (let i = 0; i < 12; i++) {
    const a = luminance(accent)
    // Also check the most strongly tinted part of the sign-in backdrop.
    const wash = pure || s.glass === '无' ? canvas : blend(accent, canvas, dark ? .16 : .12)
    if ([canvas, surface, soft, wash].every(bg => {
      const b = luminance(bg)
      return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5
    })) break
    accent = blend(accent, ink, .9)
    soft = selection()
  }
  const line = blend(ink, surface, dark ? .16 : .11)
  const tokens: Record<string, string> = {
    '--mobile-workspace-canvas': canvas, '--mobile-auth-canvas': canvas, '--mobile-workspace-surface': surface,
    '--mobile-workspace-ink': blend(tint, ink, .05), '--mobile-workspace-muted': blend(ink, surface, .74),
    '--mobile-glass-track': dark ? '#34353b' : '#c6c5c9',
    '--mobile-workspace-line': line, '--mobile-workspace-accent': accent, '--mobile-workspace-focus': accent,
    '--mobile-workspace-accent-surface': soft, '--mobile-directory-active-fill': soft,
    '--mobile-header-background': canvas, '--mobile-header-accessory-background': surface,
    '--mobile-header-accessory-border': 'transparent', '--mobile-header-accessory-color': accent,
    '--mobile-metric-grid-background': surface, '--mobile-directory-segment-track': surface,
    // #ifdef APP-HARMONY
    '--mobile-metric-card-fill': blend(accent, surface, .05),
    // #endif
    '--mobile-segmented-selection': soft, '--mobile-segmented-background': surface,
    '--mobile-row-icon-fill': s.icons === '填充' ? soft : 'transparent',
    '--glass-option-highlight': dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)',
    '--mobile-sheet-radius': '28px',
    '--mobile-workspace-on-accent': dark ? '#101012' : '#ffffff',
    '--mobile-business-button': dark ? blend(accent, '#000000', .45) : accent,
    '--mobile-workspace-search-surface': surface,
    '--mobile-rail-elevation': s.glass === '无' ? 'none' : s.glass === '极致'
      ? '0 4px 16px rgba(0,0,0,.16)' : '0 2px 8px rgba(0,0,0,.1)',
  }
  if (mono) tokens['--mobile-glass-reflection'] = dark ? '8%' : '6%'
  if (pure) tokens['--mobile-canvas-wash'] = 'none'
  if (account) {
    tokens['--mobile-identity-name-size'] = '19px'
    tokens['--mobile-list-label-size'] = '16px'
    tokens['--mobile-list-detail-size'] = '14px'
    tokens['--mobile-list-icon-size'] = s.icons === '填充' ? '32px' : '22px'
    tokens['--mobile-list-border'] = 'transparent'
  }
  if (s.scale) Object.assign(tokens, compactTypeTokens(s.scale, account))
  return tokens
}

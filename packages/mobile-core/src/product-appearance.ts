import { applyProductMode, onAppearanceModeEdit, parseAppearanceMode, type AppearanceMode } from './appearance-preference'
import { defaults, displayForStorage, normalizeDisplay, type DisplaySettings } from './display-settings'
import { productPreset, THEME_PRESETS } from './theme-presets'

type Display = ReturnType<typeof displayForStorage>
type Preferences = { display: DisplaySettings; mode?: AppearanceMode }
const key = 'art.mobile.product-appearance.v1'
const views = new Set<Display>()
let current: Preferences | undefined

// The preview opens full documents on sibling origins. A port-scoped cookie
// is limited to this loopback site. Published pages share ordinary Uni storage.
let previewCookie = ''
// #ifdef H5
if (typeof window !== 'undefined') {
  const { protocol, hostname, port } = window.location
  if (protocol === 'http:' && port && /^(?:[a-z][a-z0-9-]*\.)?workspace\.localhost$/.test(hostname)) {
    previewCookie = 'mobile-appearance-' + port + '='
  }
}
// #endif

function decode(input: unknown): Preferences | undefined {
  if (!input || typeof input !== 'object') return
  const { display, mode } = input as Record<string, unknown>
  if (!display || typeof display !== 'object' || Array.isArray(display)) return
  const clean = normalizeDisplay(display)
  // Always send the full set. A partial or malformed message cannot reset
  // unrelated preferences or inject arbitrary CSS into another application.
  for (const field of Object.keys(clean) as (keyof DisplaySettings)[]) {
    if (clean[field] !== (display as Record<string, unknown>)[field]) return
  }
  if (mode !== undefined && !parseAppearanceMode(mode)) return
  return { display: clean, mode: parseAppearanceMode(mode) }
}

function read(): Preferences | undefined {
  // #ifdef H5
  if (previewCookie) {
    try {
      const entry = document.cookie.split(/;\s*/).find(pair => pair.startsWith(previewCookie))
      if (entry) return decode(JSON.parse(decodeURIComponent(entry.slice(previewCookie.length))))
    } catch { /* Private windows can deny cookies. */ }
  }
  // #endif
  try { return decode(uni.getStorageSync(key)) } catch { return }
}

function apply(next: Preferences) {
  current = next
  applyProductMode(next.mode)
  productPreset.value = THEME_PRESETS.find(item => item.color === next.display.presetColor.toLowerCase())?.id
  views.forEach(view => { if (!view.hosted) Object.assign(view.settings, next.display) })
}

function save(next: Preferences) {
  apply(next)
  // #ifdef H5
  if (previewCookie) {
    try {
      document.cookie = previewCookie + encodeURIComponent(JSON.stringify(next)) +
        '; Domain=workspace.localhost; Path=/; Max-Age=31536000; SameSite=Strict'
    } catch { /* Still retain the settings on this origin. */ }
  }
  // #endif
  try { uni.setStorageSync(key, next) }
  catch { uni.showToast({ title: '外观已应用，暂未保存到设备', icon: 'none' }) }
}

// A direct navigation has no parent after launch. Never pin it to a stale
// workspace overlay (including when the browser restores the page from cache).
export function applyLaunchAppearance(display: Display, input: unknown, seed: string, mode: AppearanceMode) {
  const options = normalizeDisplay(input)
  if (!options.presetColor) options.presetColor = seed
  const latest = read() ?? current ?? { display: options, mode }
  display.inherit(latest.display)
  apply(latest)
}

// A child can change only the fields it edited, never a stale copy of the
// entire product state. The caller verifies the frame and its origin first.
export function acceptProductAppearance(view: Display, input: { changes?: unknown; mode?: unknown }) {
  if (!views.has(view)) return
  const latest = read() ?? current
  const base = latest?.display ?? view.settings
  const changes = input.changes
  if (changes !== undefined) {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes) || input.mode !== undefined) return
    const fields = Object.keys(changes)
    if (!fields.length || !fields.every(field => Object.prototype.hasOwnProperty.call(defaults, field))) return
  } else if (!parseAppearanceMode(input.mode)) return
  const next = decode({ display: { ...base, ...(changes || {}) }, mode: input.mode ?? latest?.mode })
  if (next) save(next)
}

export function installProductAppearance(storage: string) {
  const view = displayForStorage(storage)
  if (views.has(view)) return
  views.add(view)
  const stored = read() ?? current
  if (stored) apply(stored)
  else {
    // Preserve an existing choice on upgrade. An untouched default screen
    // must not wipe an older choice from the first app that has one.
    let legacy: unknown
    try { legacy = uni.getStorageSync(storage) } catch { /* storage unavailable */ }
    const previous = normalizeDisplay(legacy)
    if ((Object.keys(defaults) as (keyof DisplaySettings)[]).some(k => previous[k] !== defaults[k])) {
      save({ display: previous })
    }
  }
  view.onEdit(changes => {
    // A connected frame sends edits to its host. Its independent origin
    // may still have a different local record from a previous standalone run.
    if (view.hosted) return
    // Merge with the latest record even when the other tab's event is pending.
    const latest = read() ?? current
    save({ display: normalizeDisplay({ ...(latest?.display ?? view.settings), ...changes }), mode: latest?.mode })
  })
  if (views.size > 1) return
  onAppearanceModeEdit(mode => {
    if (view.hosted) return
    const latest = read() ?? current
    save({ display: latest?.display ?? normalizeDisplay(view.settings), mode })
  })
  // #ifdef H5
  if (typeof window === 'undefined') return
  const refresh = () => {
    if (view.hosted) return
    const next = read()
    if (next) apply(next)
  }
  window.addEventListener('storage', event => { if (event.key === key) refresh() })
  window.addEventListener('pageshow', refresh)
  window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
  if (previewCookie) window.cookieStore?.addEventListener('change', event => {
    if (event.changed.some(cookie => cookie.name + '=' === previewCookie)) refresh()
  })
  // #endif
}

import {
  applyProductMode, onAppearanceModeEdit, parseAppearanceMode, queueAppearanceChange,
  registerAppearanceProduct, type AppearanceMode
} from '../../composables/appearance/appearance-preference'
import { defaults, displayForStorage, normalizeDisplay, type DisplaySettings } from '../../stores/appearance/display-settings'
import { accountAppearance, productPreset, THEME_PRESETS } from '../../stores/appearance/theme-presets'
import { showMobileNotice } from '../layout/notice-host'

type Display = ReturnType<typeof displayForStorage>
type Preferences = { display: DisplaySettings; mode?: AppearanceMode }
const guestKey = 'art.mobile.product-appearance.v1'
let key = guestKey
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
  if (!key) return
  // #ifdef H5
  if (previewCookie && key === guestKey) {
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
  if (!key) return
  // #ifdef H5
  if (previewCookie && key === guestKey) {
    try {
      document.cookie = previewCookie + encodeURIComponent(JSON.stringify(next)) +
        '; Domain=workspace.localhost; Path=/; Max-Age=31536000; SameSite=Strict'
    } catch { /* Still retain the settings on this origin. */ }
  }
  // #endif
  try { uni.setStorageSync(key, next) }
  catch { showMobileNotice({ title: '外观已应用，暂未保存到设备', kind: 'error' }) }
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
  if (next) {
    save(next)
    void queueAppearanceChange(changes ? { display: changes } : { mode: next.mode })
  }
}

export function installProductAppearance(storage: string) {
  const view = displayForStorage(storage)
  if (views.has(view)) return
  views.add(view)
  // Product persistence owns this view. Do not also write the app's old,
  // unscoped display record when someone edits a personal preference.
  view.inherit(view.settings)
  if (views.size === 1) {
    try {
      if (uni.getStorageSync('art.mobile.appearance.v1:device-owner')) key = guestKey + ':guest'
    } catch { /* storage unavailable */ }
  }
  const guest = key
  const stored = read() ?? current
  if (stored) apply(stored)
  else if (key !== guestKey) apply({ display: normalizeDisplay({}) })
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
    void queueAppearanceChange({ display: changes })
  })
  if (views.size > 1) return
  registerAppearanceProduct({
    hosted: () => view.hosted,
    useAccount(owner, edits) {
      accountAppearance.value = owner !== undefined
      key = owner === undefined ? guest : owner && owner + ':display'
      const cached = read()
      apply({
        mode: edits?.mode ?? cached?.mode,
        display: normalizeDisplay({ ...cached?.display, ...edits?.display })
      })
    },
    restore(value) {
      const next = { display: value.display ?? normalizeDisplay(view.settings), mode: value.mode }
      if (JSON.stringify(next) !== JSON.stringify(current)) save(next)
    }
  })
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

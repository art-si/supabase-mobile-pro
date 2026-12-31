import { computed, readonly, ref, watch } from 'vue'
import { systemIsDark, watchSystemTheme } from '../../utils/appearance/system-appearance'
import { normalizeDisplay, type DisplaySettings } from '../../stores/appearance/display-settings'

export type AppearanceMode = 'auto' | 'light' | 'dark'
const storageKey = 'art.mobile.appearance.v1'
const metadataKey = 'mobile_appearance_v1'
const displayKey = 'mobile_display_v1'
export type AppearanceChange = { mode?: AppearanceMode; display?: DisplaySettings }
type Patch = { mode?: AppearanceMode; display?: Partial<DisplaySettings> }
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
type AccountTransport = {
  scope: string
  userId?: string
  read: () => Promise<unknown>
  write: (value: AppearanceChange) => Promise<unknown>
}
function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {}
}
export function parseAppearanceMode(value: unknown): AppearanceMode | undefined {
  return value === 'auto' || value === 'light' || value === 'dark' ? value : undefined
}
export function appearanceUpdate(value: AppearanceChange | AppearanceMode) {
  // User-editable presentation metadata only; never used for identity or access checks.
  const { mode, display } = typeof value === 'string' ? { mode: value, display: undefined } : value
  return { data: { ...(mode ? { [metadataKey]: mode } : {}), ...(display ? { [displayKey]: normalizeDisplay(display) } : {}) } }
}
function cleanFields(value: unknown) {
  const fields = asRecord(value)
  const clean = normalizeDisplay(fields)
  return Object.fromEntries(Object.entries(clean).filter(([key, val]) => fields[key] === val)) as Partial<DisplaySettings>
}
function decode(payload: unknown) {
  const outer = asRecord(payload)
  const user = outer.user ? asRecord(outer.user) : outer
  if (typeof user.id !== 'string' || !uuid.test(user.id)) throw new Error('Invalid appearance account')
  const data = asRecord(user.user_metadata)
  const fields = cleanFields(data[displayKey])
  return {
    id: user.id.toLowerCase(), mode: parseAppearanceMode(data[metadataKey]),
    display: Object.keys(fields).length ? normalizeDisplay(fields) : undefined
  }
}
function stored(key: string) {
  try { return parseAppearanceMode(uni.getStorageSync(key)) } catch { return undefined }
}
function persist(key: string, value: AppearanceMode) {
  try { uni.setStorageSync(key, value); return true } catch { return false }
}

const mode = ref<AppearanceMode>('auto')
const hostedMode = ref<AppearanceMode>()
const productMode = ref<AppearanceMode>()
const modeEdits = new Set<(value: AppearanceMode) => void>()
export function onAppearanceModeEdit(listener: (value: AppearanceMode) => void) {
  modeEdits.add(listener)
  return () => { modeEdits.delete(listener) }
}
export function applyProductMode(value: AppearanceMode | undefined) {
  productMode.value = value
}
const effectiveMode = computed(() => hostedMode.value ?? productMode.value ?? mode.value)
export function inheritAppearanceMode(value: AppearanceMode) {
  hostedMode.value = value
}
const systemDark = ref(false)
const isDark = computed(() => effectiveMode.value === 'auto' ? systemDark.value : effectiveMode.value === 'dark')
const modeClass = computed(() => isDark.value ? 'mobile-appearance-dark' : 'mobile-appearance-light')
let started = false
let managedWorkspace = false
let binding: AccountTransport | null = null
let identity = ''
let epoch = 0
let pending: Patch = {}
let inFlight: Promise<boolean> | undefined
let lastCloud = ''
const foregroundFreshMs = 60_000
let lastSyncAt: number | undefined
const foregroundHolds = new Set<symbol>()

// A local workbench build may outlive several focus changes. Only pause
// passive reads. Sign-in, edits and explicit refreshes still synchronize.
export function pauseForegroundAppearance() {
  const hold = Symbol()
  foregroundHolds.add(hold)
  return () => { foregroundHolds.delete(hold) }
}
let product: {
  // undefined is the guest, an empty string waits for a verified user.
  useAccount: (key: string | undefined, edits?: Patch) => void
  restore: (value: AppearanceChange) => void
  hosted: () => boolean
} | undefined
export function registerAppearanceProduct(adapter: NonNullable<typeof product>) {
  product = adapter
  if (binding) adapter.useAccount(identity ? cacheKey(binding.scope, identity) : '')
}
function cacheKey(scope: string, id: string) { return storageKey + ':' + scope + ':' + id }
function updateSystem() {
  try { systemDark.value = systemIsDark() } catch { systemDark.value = false }
}

export function startAppearancePreference() {
  if (started) return
  started = true
  if (!binding) mode.value = stored(storageKey) ?? 'auto'
  updateSystem()
  try { watchSystemTheme(updateSystem) } catch { /* platform may not expose a theme listener */ }
  // #ifdef H5
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    watch(isDark, dark => {
      const html = document.documentElement
      html.classList.toggle('mobile-appearance-dark', dark)
      html.classList.toggle('mobile-appearance-light', !dark)
      html.style.colorScheme = dark ? 'dark' : 'light'
    }, { immediate: true, flush: 'sync' })
    window.addEventListener('focus', () => { void refreshAppearance('foreground') })
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void refreshAppearance('foreground')
    })
    window.addEventListener('storage', e => {
      if (e.key === storageKey && !binding) mode.value = stored(storageKey) ?? 'auto'
    })
  }
  // #endif
}

function rememberPending() {
  if (!binding || !identity) return
  try { uni.setStorageSync(cacheKey(binding.scope, identity) + ':pending', pending) } catch { /* keep in memory */ }
}
function mergeEdits(older: Patch, newer: Patch): Patch {
  const display = { ...older.display, ...newer.display }
  return { mode: newer.mode ?? older.mode, display: Object.keys(display).length ? display : undefined }
}

function useAccount(scope: string, id: string) {
  identity = id
  const key = cacheKey(scope, id)
  let saved: Record<string, unknown> = {}
  try { saved = asRecord(uni.getStorageSync(key + ':pending')) } catch { /* memory only */ }
  pending = mergeEdits({ mode: parseAppearanceMode(saved.mode), display: cleanFields(saved.display) }, pending)
  mode.value = pending.mode ?? stored(key) ?? 'auto'
  product?.useAccount(key, pending)
  if (pending.mode || pending.display) rememberPending()
}

// Use the authenticated profile as the base for a patch, never another
// tab's display, an unclaimed device record, or the previous session.
async function synchronize(account: AccountTransport, generation: number) {
  const active = () => generation === epoch && !product?.hosted()
  const remote = decode(await account.read())
  if (!active() || (identity && remote.id !== identity)) return false
  if (!identity) useAccount(account.scope, remote.id)
  const key = cacheKey(account.scope, identity)
  const cloud = JSON.stringify([remote.mode, remote.display])
  if (!pending.mode && !pending.display && cloud === lastCloud) return true
  let selected = remote.mode ?? 'auto'
  let display = remote.display ?? normalizeDisplay({})
  let confirmed = cloud
  while (pending.mode || pending.display) {
    const sent = pending
    if (sent.mode) selected = sent.mode
    if (sent.display) display = normalizeDisplay({ ...display, ...sent.display })
    const change: AppearanceChange = {
      mode: sent.mode,
      display: sent.display ? display : undefined
    }
    const actual = decode(await account.write(change))
    if (!active() || actual.id !== identity || (change.mode && actual.mode !== change.mode) ||
      (change.display && JSON.stringify(actual.display) !== JSON.stringify(change.display))) return false
    if (sent === pending) {
      pending = {}
      rememberPending()
    }
    selected = actual.mode ?? selected
    display = actual.display ?? display
    confirmed = JSON.stringify([actual.mode, actual.display])
  }
  mode.value = selected
  persist(key, selected)
  lastCloud = confirmed
  product?.restore({ mode: selected, display })
  return true
}

function syncAccount(): Promise<boolean> {
  if (!binding || product?.hosted()) return Promise.resolve(true)
  if (inFlight) return inFlight
  const generation = epoch
  const task = synchronize(binding, generation).then(ok => {
    if (ok && generation === epoch) lastSyncAt = Date.now()
    return ok
  }).catch(() => false).finally(() => {
    if (inFlight === task) inFlight = undefined
  })
  inFlight = task
  return task
}
export function queueAppearanceChange(change: Patch) {
  if (!binding || product?.hosted()) return Promise.resolve(true)
  pending = mergeEdits(pending, change)
  rememberPending()
  return syncAccount()
}
export async function refreshAppearance(reason: 'manual' | 'foreground' = 'manual'): Promise<void> {
  updateSystem()
  if (reason === 'foreground' && !inFlight && !pending.mode && !pending.display) {
    const age = lastSyncAt === undefined ? Infinity : Date.now() - lastSyncAt
    if (foregroundHolds.size || (age >= 0 && age < foregroundFreshMs)) return
  }
  await syncAccount()
}

export function connectAppearanceAccount(account: AccountTransport | null) {
  if (account === binding) return
  binding = account
  epoch++
  identity = ''
  inFlight = undefined
  pending = {}
  lastCloud = ''
  lastSyncAt = undefined
  foregroundHolds.clear()
  mode.value = account ? 'auto' : stored(storageKey) ?? 'auto'
  if (product?.hosted()) return
  if (account?.userId && uuid.test(account.userId)) useAccount(account.scope, account.userId.toLowerCase())
  else product?.useAccount(account ? '' : undefined)
  if (account) void refreshAppearance()
}

export async function selectAppearanceMode(value: AppearanceMode): Promise<boolean> {
  if (!parseAppearanceMode(value)) return false
  modeEdits.forEach(listener => listener(value))
  if (hostedMode.value) {
    hostedMode.value = value
    return true
  }
  mode.value = value
  if (!binding) return persist(storageKey, value)
  return queueAppearanceChange({ mode: value })
}

export function enableManagedWorkspaceAppearance() {
  managedWorkspace = true
  startAppearancePreference()
}

export function usesManagedWorkspaceAppearance() { return managedWorkspace }

export function useAppearancePreference() {
  startAppearancePreference()
  return { mode: readonly(effectiveMode), isDark, modeClass, selectMode: selectAppearanceMode, refreshAppearance }
}

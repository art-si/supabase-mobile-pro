import { computed, readonly, ref, watch } from 'vue'
import { systemIsDark, watchSystemTheme } from './system-appearance'

export type AppearanceMode = 'auto' | 'light' | 'dark'
const storageKey = 'art.mobile.appearance.v1'
const metadataKey = 'mobile_appearance_v1'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
type AccountTransport = {
  scope: string
  read: () => Promise<unknown>
  write: (value: AppearanceMode) => Promise<unknown>
}
function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {}
}
export function parseAppearanceMode(value: unknown): AppearanceMode | undefined {
  return value === 'auto' || value === 'light' || value === 'dark' ? value : undefined
}
export function appearanceUpdate(value: AppearanceMode) {
  // User-editable presentation metadata only; never used for identity or access checks.
  return { data: { [metadataKey]: value } }
}
function decode(payload: unknown) {
  const outer = asRecord(payload)
  const user = outer.user ? asRecord(outer.user) : outer
  if (typeof user.id !== 'string' || !uuid.test(user.id)) throw new Error('Invalid appearance account')
  return { id: user.id.toLowerCase(), mode: parseAppearanceMode(asRecord(user.user_metadata)[metadataKey]) }
}
function stored(key: string) {
  try { return parseAppearanceMode(uni.getStorageSync(key)) } catch { return undefined }
}
function persist(key: string, value: AppearanceMode) {
  try { uni.setStorageSync(key, value); return true } catch { return false }
}

const mode = ref<AppearanceMode>('auto')
const hostedMode = ref<AppearanceMode>()
// Only an explicit product-wide choice takes priority over the account default.
// Observing another tab must never issue an account update.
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
let edits = 0
let pendingWrites = 0
let queue = Promise.resolve()
let activeRead: Promise<void> | undefined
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
    window.addEventListener('focus', () => { void refreshAppearance() })
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void refreshAppearance()
    })
    window.addEventListener('storage', e => {
      if (e.key === storageKey && !binding) mode.value = stored(storageKey) ?? 'auto'
    })
  }
  // #endif
}

export async function refreshAppearance(): Promise<void> {
  updateSystem()
  if (!binding || pendingWrites) return
  if (activeRead) return activeRead
  const account = binding
  const currentEpoch = epoch
  const revision = edits
  const read = (async () => {
    try {
      const verified = decode(await account.read())
      if (currentEpoch !== epoch) return
      if (identity && identity !== verified.id) return
      identity = verified.id
      if (revision !== edits || pendingWrites) return
      const key = cacheKey(account.scope, identity)
      mode.value = verified.mode ?? stored(key) ?? 'auto'
      if (verified.mode) persist(key, verified.mode)
    } catch { /* network and sign-in are independent of appearance */ }
  })()
  activeRead = read
  try { await read } finally { if (activeRead === read) activeRead = undefined }
}

export function connectAppearanceAccount(account: AccountTransport | null) {
  if (account === binding) return
  binding = account
  epoch++
  identity = ''
  activeRead = undefined
  pendingWrites = 0
  queue = Promise.resolve()
  mode.value = account ? 'auto' : stored(storageKey) ?? 'auto'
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
  const revision = ++edits
  const account = binding
  if (!account) return persist(storageKey, value)
  const currentEpoch = epoch
  pendingWrites++
  const work = queue.then(async () => {
    if (currentEpoch !== epoch) return false
    if (revision !== edits) return true
    const user = identity || decode(await account.read()).id
    if (currentEpoch !== epoch) return false
    if (revision !== edits) return true
    identity = user
    persist(cacheKey(account.scope, user), value)
    const result = decode(await account.write(value))
    return currentEpoch === epoch && result.id === user && result.mode === value
  }).catch(() => false).finally(() => {
    if (currentEpoch === epoch) pendingWrites--
  })
  queue = work.then(() => undefined)
  return work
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

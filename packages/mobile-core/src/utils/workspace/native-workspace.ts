import type { DirectoryApplication } from '../../api/directory/application-directory'

export interface NativeWorkspaceHost {
  back(): void
  switchApp(code: string): void
  signOut(): Promise<void>
}

// This adapter and the host live in one compiled JS runtime. Never put the
// access token in a page parameter, clipboard, storage or a global event.
export interface NativeWorkspaceGrant {
  access: string
  application: DirectoryApplication
}

export interface NativeWorkspaceClient {
  /** Check public availability without sending a credential. */
  checkAvailability(): Promise<void>
  enter(grant: NativeWorkspaceGrant, host: NativeWorkspaceHost): Promise<void>
  leave(): void
}

export function sharedBuiltin(entry: DirectoryApplication) {
  const policy = entry.workspace?.[entry.code]
  return entry.visible && entry.available && !entry.appId && policy?.status === 'active' &&
    policy.mode === 'builtin' && policy.login === 'shared'
}

export function createNativeWorkspace(clients: Record<string, NativeWorkspaceClient>,
  authorize: (entry: DirectoryApplication) => Promise<NativeWorkspaceGrant | null>, host: NativeWorkspaceHost) {
  let active: NativeWorkspaceClient | undefined
  let pending: { indicator: { value: string }; dispatched: boolean } | undefined
  let version = 0

  function has(code: string) {
    return Object.prototype.hasOwnProperty.call(clients, code)
  }

  function finishOpening() {
    const indicator = pending?.indicator
    pending = undefined
    if (indicator) indicator.value = ''
  }

  function cancel() {
    if (pending && !pending.dispatched) close()
  }

  function close() {
    version++
    const client = active
    active = undefined
    finishOpening()
    client?.leave()
  }

  async function open(entry: DirectoryApplication, isCurrent: () => boolean, replace = false, indicator = { value: '' }) {
    if (pending || active || !isCurrent()) return
    if (!sharedBuiltin(entry) || !has(entry.code)) throw new Error('Native workspace client unavailable')
    const client = clients[entry.code]
    const attempt = ++version
    const launch = { indicator, dispatched: false }
    pending = launch
    try {
      indicator.value = entry.code
      const [grant] = await Promise.all([authorize(entry), client.checkAvailability()])
      if (attempt !== version || !isCurrent()) return
      if (!grant?.access || !grant.application || grant.application.code !== entry.code || !sharedBuiltin(grant.application))
        throw new Error('Workspace directory changed')
      active = client
      await client.enter(grant, host)
      if (attempt !== version) return
      if (!isCurrent()) { close(); return }
      // Only a statically registered name can pick the local page.
      const url = '/clients/' + entry.code + '/pages/home/index'
      // Android cannot retract a navigation once its Activity has been requested.
      launch.dispatched = true
      await new Promise<void>((success, fail) => {
        if (replace) uni.redirectTo({ url, success: () => success(), fail })
        else uni.navigateTo({ url, success: () => success(), fail })
      })
    } catch (error) {
      if (attempt !== version) return
      close()
      throw error
    } finally {
      // A cancelled request can finish after a new launch of the same app.
      if (attempt === version) finishOpening()
    }
  }

  return { has, open, cancel, close }
}

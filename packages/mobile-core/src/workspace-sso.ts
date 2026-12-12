/** Browser-only handoff between individually deployed first-party mobile apps. */
export const WORKSPACE_APPS = ['platform', 'tms', 'vms'] as const
export type WorkspaceApp = typeof WORKSPACE_APPS[number]
const marker = 'workspaceLaunch'
const protocol = 'art-mobile-workspace.v1'
const timeoutMs = 15_000

export function isWorkspaceApp(value: string): value is WorkspaceApp {
  return WORKSPACE_APPS.some(app => app === value)
}

function trustedUrl(value: string) {
  try {
    const url = new URL(value)
    const loopback = ['localhost', '127.0.0.1'].includes(url.hostname)
    if (url.username || url.password || url.origin === 'null') return null
    return url.protocol === 'https:' || (import.meta.env.DEV && loopback && url.protocol === 'http:') ? url : null
  } catch { return null }
}

function sameApi(value: string) {
  const url = trustedUrl(value)
  return url && url.pathname === '/' && !url.search && !url.hash ? url.origin : ''
}

function shortToken(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 12 && value.length <= 8_192 && /^[A-Za-z0-9_.-]+$/.test(value)
}

export function hasWorkspaceLaunch() {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get(marker) === '1'
}

export type WorkspaceLaunchResult = 'opened' | 'blocked' | 'invalid'
export function openWorkspaceApp({
  destination, app, api, readAccess,
}: {
  destination: string; app: WorkspaceApp; api: string;
  readAccess: (app: WorkspaceApp) => Promise<string | null>
}): WorkspaceLaunchResult {
  const target = trustedUrl(destination)
  const project = sameApi(api)
  if (!target || !project) return 'invalid'

  // Open synchronously within the user's click. The only URL parameter is a
  // non-secret marker; the password, bearer and refresh token never enter URLs.
  const opened = window.open('about:blank', '_blank')
  if (!opened) return 'blocked'
  const popup: Window = opened
  target.searchParams.set(marker, '1')
  const origin = target.origin
  let timer: ReturnType<typeof setTimeout>
  function cleanup() {
    clearTimeout(timer)
    window.removeEventListener('message', onMessage)
  }
  async function onMessage(event: MessageEvent) {
    if (event.source !== popup || event.origin !== origin) return
    const data = event.data
    const port = event.ports[0]
    if (!port || data?.protocol !== protocol || data?.app !== app || data?.api !== project
      || typeof data.nonce !== 'string' || !/^[a-f0-9]{32}$/.test(data.nonce)) return
    cleanup()
    try {
      const token = await readAccess(app)
      if (popup.closed) return
      port.postMessage({ protocol, nonce: data.nonce, access: shortToken(token) ? token : null })
    } catch {
      port.postMessage({ protocol, nonce: data.nonce, access: null })
    } finally {
      port.close()
    }
  }
  window.addEventListener('message', onMessage)
  timer = setTimeout(cleanup, timeoutMs)
  try { popup.location.replace(target.href) }
  catch { cleanup(); popup.close(); return 'invalid' }
  return 'opened'
}

export function requestWorkspaceAccess({ app, api, workspaceOrigin }: {
  app: WorkspaceApp; api: string; workspaceOrigin?: string
}): Promise<string | null> {
  if (!hasWorkspaceLaunch()) return Promise.resolve(null)
  const host = trustedUrl(workspaceOrigin ?? '')
  const project = sameApi(api)
  const parent = window.opener
  if (!host || host.href !== host.origin + '/' || !project || !parent || parent.closed)
    return Promise.resolve(null)

  // This private channel ends after the handoff. Detach the opener so child
  // navigation cannot later replace the workspace tab.
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
  const channel = new MessageChannel()
  return new Promise(resolve => {
    const finish = (value: string | null) => {
      clearTimeout(timer)
      channel.port1.close()
      try { window.opener = null } catch { /* platform managed opener */ }
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), timeoutMs)
    channel.port1.onmessage = event => {
      const data = event.data
      if (data?.protocol !== protocol || data?.nonce !== nonce) return
      finish(shortToken(data.access) ? data.access : null)
    }
    try { parent.postMessage({ protocol, app, api: project, nonce }, host.origin, [channel.port2]) }
    catch { channel.port2.close(); finish(null) }
  })
}

/** Browser-only handoff between individually deployed first-party mobile apps. */
import { applicationCode } from './application-directory'

export type WorkspaceApp = string
const marker = 'workspaceLaunch'
const protocol = 'art-mobile-workspace.v1'
const timeoutMs = 15_000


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
  destination, app, api, readAccess, trustedOrigin, canResume,
}: {
  destination: string; app: WorkspaceApp; api: string; trustedOrigin: string;
  readAccess: (app: WorkspaceApp) => Promise<string | null>
  canResume?: () => boolean
}): WorkspaceLaunchResult {
  const target = trustedUrl(destination)
  const project = sameApi(api)
  if (!target || !project || !applicationCode(app) || target.origin !== trustedOrigin) return 'invalid'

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
      const renewable = canResume && data.renewable === true && shortToken(token) && canResume()
      const lease = renewable ? randomId() + randomId() : undefined
      if (lease && canResume) offerRenewal(popup, origin, app, project, lease, readAccess, canResume)
      const access = shortToken(token) && (!canResume || canResume()) ? token : null
      port.postMessage({ protocol, nonce: data.nonce, access, ...(lease ? { lease } : {}) })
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

export function requestWorkspaceAccess({ app, api, workspaceOrigin, receiveLease }: {
  app: WorkspaceApp; api: string; workspaceOrigin?: string; receiveLease?: (lease: string) => void
}): Promise<string | null> {
  if (!hasWorkspaceLaunch()) return Promise.resolve(null)
  const host = trustedUrl(workspaceOrigin ?? '')
  const project = sameApi(api)
  const parent = window.opener
  if (!applicationCode(app) || !host || host.href !== host.origin + '/' || !project || !parent || parent.closed)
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
      if (shortToken(data.access) && typeof data.lease === 'string' && /^[a-f0-9]{64}$/.test(data.lease)) receiveLease?.(data.lease)
      finish(shortToken(data.access) ? data.access : null)
    }
    try { parent.postMessage({ protocol, app, api: project, nonce, ...(receiveLease ? { renewable: true } : {}) }, host.origin, [channel.port2]) }
    catch { channel.port2.close(); finish(null) }
  })
}

const leaseLifetime = 30 * 60 * 1000
const leaseProtocol = 'art-mobile-workspace.resume.v1'
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')

// Only an opted-in child that completed the original handoff can request another
// short grant. A stored lease is useless in a different tab or without its parent.
function offerRenewal(
  popup: Window, origin: string, app: string, project: string, lease: string,
  readAccess: (app: WorkspaceApp) => Promise<string | null>, canResume: () => boolean,
) {
  const expires = Date.now() + leaseLifetime
  const proof = lease.slice(32)
  const id = lease.slice(0, 32)
  let pending = false
  let closed = false
  function stop() {
    closed = true
    clearInterval(timer)
    window.removeEventListener('message', handle)
    window.removeEventListener('pagehide', stop)
  }
  function current() { return !closed && !popup.closed && Date.now() < expires && canResume() }
  function beacon() {
    if (!current()) { stop(); return }
    // Non-credential rendezvous only. The child detaches its opener and can
    // learn the sender window again on reload, without restoring window.opener.
    try { popup.postMessage({ protocol: leaseProtocol, app, api: project, proof }, origin) }
    catch { stop() }
  }
  async function handle(event: MessageEvent) {
    if (event.source !== popup || event.origin !== origin || pending) return
    const data = event.data
    const port = event.ports[0]
    if (!port || data?.protocol !== leaseProtocol || data.app !== app || data.api !== project ||
      data.id !== id || typeof data.nonce !== 'string' || !/^[a-f0-9]{32}$/.test(data.nonce)) return
    pending = true
    const response = { protocol: leaseProtocol, nonce: data.nonce }
    try {
      const access = current() ? await readAccess(app) : null
      if (!current() || !shortToken(access)) {
        port.postMessage({ ...response, access: null })
        stop()
      } else port.postMessage({ ...response, access })
    } catch { port.postMessage({ ...response, retry: true }) }
    finally { pending = false; port.close() }
  }
  const timer = setInterval(beacon, 1200)
  window.addEventListener('message', handle)
  window.addEventListener('pagehide', stop)
}

export async function resumeWorkspaceAccess({ app, api, workspaceOrigin, lease }: {
  app: WorkspaceApp; api: string; workspaceOrigin: string; lease: string
}): Promise<string | null> {
  const host = trustedUrl(workspaceOrigin)
  const project = sameApi(api)
  if (!applicationCode(app) || !host || host.href !== host.origin + '/' || !project || !/^[a-f0-9]{64}$/.test(lease)) {
    return null
  }
  const nonce = randomId()
  return new Promise((resolve, reject) => {
    let port: MessagePort | undefined
    const late = () => finish(null, true)
    // A hidden Workspace can have throttled timers. Silence is not revocation.
    let timer = setTimeout(late, 5500)
    function finish(value: string | null, retry = false) {
      clearTimeout(timer)
      window.removeEventListener('message', receive)
      port?.close()
      if (retry) reject(new Error('工作台授权暂时不可用，请重试'))
      else resolve(value)
    }
    function receive(event: MessageEvent) {
      if (!host || event.origin !== host.origin || !event.source || port) return
      const data = event.data
      if (data?.protocol !== leaseProtocol || data.app !== app || data.api !== project || data.proof !== lease.slice(32)) return
      window.removeEventListener('message', receive)
      clearTimeout(timer)
      timer = setTimeout(late, timeoutMs)
      const channel = new MessageChannel()
      port = channel.port1
      port.onmessage = answer => {
        const reply = answer.data
        if (reply?.protocol !== leaseProtocol || reply.nonce !== nonce) return
        finish(shortToken(reply.access) ? reply.access : null, reply.retry === true)
      }
      try {
        const parent = event.source as Window
        parent.postMessage({ protocol: leaseProtocol, app, api: project, id: lease.slice(0, 32), nonce }, host.origin, [channel.port2])
      } catch { finish(null, true) }
    }
    window.addEventListener('message', receive)
  })
}

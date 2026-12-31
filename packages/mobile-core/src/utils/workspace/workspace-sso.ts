/** Browser-only handoff between individually deployed first-party mobile apps. */
import { bindDirectoryPlatform, packageOrigin, packageTarget } from './workspace-delivery'
import { applicationCode } from '../../api/directory/application-directory'
import { isLocalWorkspacePreview, localWorkspaceClient } from './workspace-preview'

export { isLocalWorkspacePreview }

export type WorkspaceApp = string
const marker = 'workspaceLaunch'
const protocol = 'art-mobile-workspace.v1'
const timeoutMs = 15_000
let connectedHost = ''
const scopeKey = 'mobile-workspace:login-scope'

// A non-secret tab identifier survives reload, but not a new workspace sign-in.
// It only partitions child storage. Every launch still requires a fresh grant.
export function resetWorkspaceScope() {
  // #ifdef H5
  try { window.sessionStorage.removeItem(scopeKey) } catch { /* storage disabled */ }
  // #endif
}

function workspaceScope() {
  try {
    const saved = window.sessionStorage.getItem(scopeKey)
    if (saved && /^[a-f0-9]{32}$/.test(saved)) return saved
    const scope = randomId()
    window.sessionStorage.setItem(scopeKey, scope)
    return scope
  } catch { return undefined }
}

// A combined H5 release pins both ends of the channel. Never infer a
// same-origin grant from a directory URL, a referrer or a query parameter.
export function bundledAppUrl(app: string) {
  const root = trustedUrl(import.meta.env.VITE_MOBILE_WORKSPACE_URL || '')
  const apps = String(import.meta.env.VITE_WORKSPACE_PAGES_APPS || '').split(',')
  if (!root || root.protocol !== 'https:' || !root.pathname.endsWith('/') || root.search || root.hash ||
      !applicationCode(app) || !apps.includes(app)) return ''
  // Capacitor routes extensionless paths to the shell, even inside an app iframe.
  return new URL('apps/' + app + (packageTarget() ? '/index.html' : '/'), root).href
}

function atPage(current: Location, expected: string) {
  return current.origin + current.pathname === expected || (expected.endsWith('/') && current.origin + current.pathname === expected + 'index.html')
}

function bundledParent(app: string) {
  const target = bundledAppUrl(app)
  if (!target || typeof window === 'undefined' || window.parent === window) return false
  try {
    return window.parent === window.top && atPage(window.location, target) &&
      atPage(window.parent.location, import.meta.env.VITE_MOBILE_WORKSPACE_URL)
  } catch { return false }
}

// A packaged shell can also host the pinned online edition. No origin is ever taken from a URL parameter.
function shellParent() {
  return typeof window !== 'undefined' && window.parent !== window && !!import.meta.env.VITE_WORKSPACE_PAGES_APPS &&
    new URLSearchParams(window.location.search).get('workspaceShell') === '1'
}
function frameOrigin(configured: string) {
  return shellParent() ? packageOrigin : configured
}
function launchHost(configured:string, app:string) {
  if (!shellParent()) return trustedUrl(configured)
  const pinned = bundledAppUrl(app)
  return pinned && atPage(window.location, pinned) ? trustedUrl(packageOrigin) : null
}

/** Both an embedded client and an authorized workspace popup can return to their host. */
export function hasConnectedWorkspace(origin: string) {
  return typeof window !== 'undefined' && !!origin && connectedHost === frameOrigin(origin)
}

export function fromWorkspace(origin: string) {
  return hasConnectedWorkspace(origin) && window.parent !== window
}

export function isPreviewWorkspaceOrigin(url: URL) {
  return isLocalWorkspacePreview() && url.hostname === 'workspace.localhost' &&
    url.protocol === 'http:' && url.port === window.location.port
}

function trustedUrl(value: string, previewApp?: string) {
  try {
    const url = new URL(value)
    const loopback = ['localhost', '127.0.0.1'].includes(url.hostname)
    const localPreview = import.meta.env.DEV && previewApp && typeof window !== 'undefined' &&
      window.location.hostname === 'workspace.localhost' && url.port === window.location.port &&
      localWorkspaceClient(previewApp, url)
    if (url.username || url.password || url.origin === 'null') return null
    return url.protocol === 'https:' || (url.protocol === 'http:' &&
      ((import.meta.env.DEV && loopback) || localPreview || isPreviewWorkspaceOrigin(url))) ? url : null
  } catch { return null }
}

function sameApi(value: string) {
  const url = trustedUrl(value)
  return url && url.pathname === '/' && !url.search && !url.hash ? url.origin : ''
}

function shellPlatform() {
  return window.location.origin === packageOrigin && packageTarget() ? { platform: packageTarget() } : {}
}

function shortToken(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 12 && value.length <= 8_192 && /^[A-Za-z0-9_.-]+$/.test(value)
}

export function removeWorkspaceMarker() {
  const url = new URL(window.location.href)
  url.searchParams.delete(marker)
  history.replaceState(history.state, document.title, url.pathname + url.search + url.hash)
}

export function hasWorkspaceLaunch() {
  if (typeof window === 'undefined') return false
  if (import.meta.env.VITE_WORKSPACE_PAGES_APPS && window.parent === window) return false
  return new URLSearchParams(window.location.search).get(marker) === '1'
}

export function openWorkspaceApp({
  frame, destination, app, api, readAccess, trustedOrigin, isCurrent, onReturn, onConnect, onSwitch,
}: {
  frame: HTMLIFrameElement; destination: string; app: WorkspaceApp; api: string; trustedOrigin: string;
  readAccess: (app: WorkspaceApp) => Promise<string | null>
  isCurrent: () => boolean; onReturn: () => void; onConnect?: () => void;
  onSwitch?: (code: string) => void
}): (() => void) | null {
  const target = trustedUrl(destination, app)
  const project = sameApi(api)
  const frameWindow = frame.contentWindow
  if (!frameWindow || !target || !project || !applicationCode(app) || target.origin !== trustedOrigin) return null
  const bundled = target.origin === window.location.origin
  if (bundled && (window.top !== window || target.href !== bundledAppUrl(app) ||
      !atPage(window.location, import.meta.env.VITE_MOBILE_WORKSPACE_URL))) return null
  const child: Window = frameWindow

  // Only a non-secret marker travels in the frame URL. The private channel
  // below is bound to this WindowProxy, origin, application and Auth project.
  target.searchParams.set(marker, '1')
  if (packageTarget() && !bundled && window.location.origin === packageOrigin) target.searchParams.set('workspaceShell', '1')
  const origin = target.origin
  let pending = false
  let closed = false
  let cancelRenewal: (() => void) | undefined
  function current() {
    if (closed || !frame.isConnected || !isCurrent()) return false
    if (!bundled) return true
    try {
      return atPage(child.location, destination) && atPage(window.location, import.meta.env.VITE_MOBILE_WORKSPACE_URL)
    } catch { return false }
  }
  function cleanup() {
    closed = true
    cancelRenewal?.()
    window.removeEventListener('message', onMessage)
    window.removeEventListener('pagehide', cleanup)
  }
  async function onMessage(event: MessageEvent) {
    if (!current() || event.source !== child || event.origin !== origin) return
    const data = event.data
    if (data?.protocol === protocol && data.type === 'return') { onReturn(); return }
    if (data?.protocol === protocol && data.type === 'switch') {
      if (typeof data.app === 'string' && data.app !== app && applicationCode(data.app)) onSwitch?.(data.app)
      return
    }
    if (pending) return
    const port = event.ports[0]
    if (!port || data?.protocol !== protocol || data?.app !== app || data?.api !== project
      || typeof data.nonce !== 'string' || !/^[a-f0-9]{32}$/.test(data.nonce)) return
    pending = true
    try {
      onConnect?.()
      const token = await readAccess(app)
      const access = current() && shortToken(token) ? token : null
      const lease = access && data.renewable === true ? randomId() + randomId() : undefined
      if (lease) {
        cancelRenewal?.()
        cancelRenewal = offerRenewal(child, origin, app, project, lease, readAccess, current)
      }
      const scope = access && data.separateLogin === true ? workspaceScope() : undefined
      port.postMessage({ protocol, nonce: data.nonce, access, ...shellPlatform(), ...(lease ? { lease } : {}), ...(scope ? { scope } : {}) })
    } catch {
      port.postMessage({ protocol, nonce: data.nonce, access: null })
    } finally {
      pending = false
      port.close()
    }
  }
  window.addEventListener('message', onMessage)
  window.addEventListener('pagehide', cleanup)
  // Keep the frame binding while mounted (an app may reload its own entry).
  // The child itself bounds each individual request to timeoutMs.
  frame.src = target.href
  return cleanup
}

export function workspaceReturnLocation(workspaceOrigin: string, returnUrl?: string): string {
  const host = trustedUrl(workspaceOrigin)
  if (!host || host.href !== host.origin + '/') return ''
  const target = returnUrl ? trustedUrl(returnUrl) : host
  if (!target || target.origin !== host.origin || target.search || target.hash) return ''
  return target.href
}

export function configuredWorkspaceReturn() {
  return workspaceReturnLocation(
    String(import.meta.env.VITE_MOBILE_WORKSPACE_ORIGIN || '').trim(),
    String(import.meta.env.VITE_MOBILE_WORKSPACE_RETURN_URL || '').trim()
  )
}

export function returnToWorkspaceFrame(workspaceOrigin: string): boolean {
  const host = trustedUrl(frameOrigin(workspaceOrigin))
  if (!host || host.href !== host.origin + '/' || window.parent === window) return false
  window.parent.postMessage({ protocol, type: 'return' }, host.origin)
  return true
}

export function switchWorkspaceFrame(workspaceOrigin: string, app: string): boolean {
  const host = trustedUrl(frameOrigin(workspaceOrigin))
  if (!host || host.href !== host.origin + '/' || window.parent === window || !applicationCode(app)) return false
  window.parent.postMessage({ protocol, app, type: 'switch' }, host.origin)
  return true
}

export function requestWorkspaceAccess({ app, api, workspaceOrigin, receiveLease, receiveScope }: {
  app: WorkspaceApp; api: string; workspaceOrigin?: string; receiveLease?: (lease: string) => void
  receiveScope?: (scope: string) => void
}): Promise<string | null> {
  if (!hasWorkspaceLaunch()) return Promise.resolve(null)
  const host = launchHost(workspaceOrigin ?? '', app)
  const project = sameApi(api)
  const parent = window.parent !== window ? window.parent : window.opener
  if (host?.origin === window.location.origin && !bundledParent(app)) return Promise.resolve(null)
  if (!applicationCode(app) || !host || host.href !== host.origin + '/' || !project || !parent || parent.closed)
    return Promise.resolve(null)
  if (window.parent !== window) document.documentElement.classList.add('mobile-workspace-embedded')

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
      if (shortToken(data.access)) {
        connectedHost = host.origin
        if (typeof data.scope === 'string' && /^[a-f0-9]{32}$/.test(data.scope)) receiveScope?.(data.scope)
        bindDirectoryPlatform(connectedHost, data.platform)
        if (typeof data.lease === 'string' && /^[a-f0-9]{64}$/.test(data.lease)) receiveLease?.(data.lease)
      }
      finish(shortToken(data.access) ? data.access : null)
    }
    try { parent.postMessage({ protocol, app, api: project, nonce, ...(receiveLease ? { renewable: true } : {}), ...(receiveScope ? { separateLogin: true } : {}) }, host.origin, [channel.port2]) }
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
      } else port.postMessage({ ...response, access, ...shellPlatform() })
    } catch { port.postMessage({ ...response, retry: true }) }
    finally { pending = false; port.close() }
  }
  const timer = setInterval(beacon, 1200)
  window.addEventListener('message', handle)
  window.addEventListener('pagehide', stop)
  return stop
}

export async function resumeWorkspaceAccess({ app, api, workspaceOrigin, lease }: {
  app: WorkspaceApp; api: string; workspaceOrigin: string; lease: string
}): Promise<string | null> {
  const host = launchHost(workspaceOrigin, app)
  const project = sameApi(api)
  if (host?.origin === window.location.origin && !bundledParent(app)) return null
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
      if (host.origin === window.location.origin && event.source !== window.parent) return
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
        if (shortToken(reply.access)) {
          connectedHost = host.origin
          bindDirectoryPlatform(connectedHost, reply.platform)
        }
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

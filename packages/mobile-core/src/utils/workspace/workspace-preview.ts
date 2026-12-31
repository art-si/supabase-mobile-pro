/** Only the single-server preview compiler sets the flag. A regular H5 build
 * on a loopback host must never opt in based on its address or mode alone. */
declare const __MOBILE_PREVIEW_HOSTS__: readonly string[]
declare const __MOBILE_PREVIEW_CLIENTS__: readonly string[]

const hosts = typeof __MOBILE_PREVIEW_HOSTS__ === 'undefined' ? [] : __MOBILE_PREVIEW_HOSTS__
const clients = typeof __MOBILE_PREVIEW_CLIENTS__ === 'undefined' ? [] : __MOBILE_PREVIEW_CLIENTS__

export function isLocalWorkspaceHost(hostname: string) {
  return hosts.some(app => hostname === app + '.workspace.localhost')
}

export function localWorkspaceClient(app: string, url: URL) {
  if (url.hostname !== app + '.workspace.localhost' || url.search || url.hash) return false
  if (isLocalWorkspaceHost(url.hostname)) return true
  // Field apps must be explicitly mounted by this workbench. Their standalone
  // websites, local port overrides and personal tools never inherit a session.
  return clients.includes(app) &&
    url.pathname === '/__workspace-local/' + app + '/' &&
    String(import.meta.env.VITE_MOBILE_LOCAL_SOURCE_APPS || '').split(',').includes(app)
}

export function isLocalWorkspacePreview() {
  if (import.meta.env.VITE_MOBILE_LOCAL_WORKSPACE_BUILD !== '1' || typeof window === 'undefined') return false
  const app = import.meta.env.VITE_MOBILE_LOCAL_WORKSPACE_APP
  return app ? window.location.protocol === 'http:' && window.location.hostname === app + '.workspace.localhost'
    : isLocalWorkspaceHost(window.location.hostname)
}

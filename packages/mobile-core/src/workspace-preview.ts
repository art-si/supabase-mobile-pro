/** Only the single-server preview compiler sets the flag. A regular H5 build
 * on a loopback host must never opt in based on its address or mode alone. */
export const localAppHost = /^(platform|mdm|tms|vms)\.workspace\.localhost$/

export function localWorkspaceClient(app: string, url: URL) {
  if (url.hostname !== app + '.workspace.localhost' || url.search || url.hash) return false
  if (localAppHost.test(url.hostname)) return true
  // Field apps must be explicitly mounted by this workbench. Their standalone
  // websites, local port overrides and personal tools never inherit a session.
  return ['smis','tms-driver','tms-shipper'].includes(app) &&
    url.pathname === '/__workspace-local/' + app + '/' &&
    String(import.meta.env.VITE_MOBILE_LOCAL_SOURCE_APPS || '').split(',').includes(app)
}

export function isLocalWorkspacePreview() {
  if (import.meta.env.VITE_MOBILE_LOCAL_WORKSPACE_BUILD !== '1' || typeof window === 'undefined') return false
  const app = import.meta.env.VITE_MOBILE_LOCAL_WORKSPACE_APP
  return app ? window.location.protocol === 'http:' && window.location.hostname === app + '.workspace.localhost'
    : localAppHost.test(window.location.hostname)
}

/** Only the single-server preview compiler sets the flag. A regular H5 build
 * on a loopback host must never opt in based on its address or mode alone. */
export const localAppHost = /^(platform|tms|vms)\.workspace\.localhost$/

export function isLocalWorkspacePreview() {
  if (import.meta.env.VITE_MOBILE_LOCAL_WORKSPACE_BUILD !== '1' || typeof window === 'undefined') return false
  const app = import.meta.env.VITE_MOBILE_LOCAL_WORKSPACE_APP
  return app ? window.location.protocol === 'http:' && window.location.hostname === app + '.workspace.localhost'
    : localAppHost.test(window.location.hostname)
}

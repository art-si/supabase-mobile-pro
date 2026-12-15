/** Only the single-server preview compiler sets the flag. A regular H5 build
 * on a loopback host must never opt in based on its address or mode alone. */
export const localAppHost = /^(platform|tms|vms)\.workspace\.localhost$/

export function isLocalWorkspacePreview() {
  return import.meta.env.VITE_MOBILE_LOCAL_WORKSPACE_BUILD === '1' &&
    typeof window !== 'undefined' && localAppHost.test(window.location.hostname)
}

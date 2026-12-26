// Legacy RPCs may omit metadata or return SQL NULL. Reject malformed flags and
// conflicting aliases rather than granting access from the more permissive one.
function enabled(flag: unknown) {
  return flag == null || flag === true || flag === 'true' || flag === 1 || flag === '1'
}

export function enabledPermission(meta: unknown): boolean {
  if (meta == null) return true
  return typeof meta === 'object' && !Array.isArray(meta) &&
    (!('isEnable' in meta) || enabled(meta.isEnable)) &&
    (!('is_enable' in meta) || enabled(meta.is_enable))
}

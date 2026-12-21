// App CSS variables cannot contain another var(). Resolve app-owned aliases
// against Pro's current numeric/system tokens before binding them to the page.
// Missing inputs remain absent so a consumer's authored fallback can apply.
export function resolveNativeStyleAliases(values: Readonly<Record<string, string>>, aliases: Readonly<Record<string, string>>) {
  const resolved: Record<string, string> = {}
  function read(name: string, visited: Set<string>): string | undefined {
    if (values[name] !== undefined) return values[name]
    if (resolved[name] !== undefined) return resolved[name]
    if (visited.has(name) || aliases[name] === undefined) return undefined
    visited.add(name)
    const value = read(aliases[name], visited)
    if (value !== undefined && !value.includes('var(')) resolved[name] = value
    return resolved[name]
  }
  for (const name of Object.keys(aliases)) read(name, new Set())
  return resolved
}

// Runtime counterpart of styles/native-layout.scss for rows whose final border
// is conditional. Preserve the outer minimum AND padding when text grows;
// removing padding instead makes a two-line row shorter than its Web version.
export function nativeInsetRowStyle(minimum: number, padding: number, borderBottom = 1) {
  return {
    minHeight: `${Math.max(0, minimum - padding * 2 - borderBottom)}px`,
    padding: `${padding}px 0px`,
    borderBottomWidth: `${borderBottom}px`
  }
}

// Mirror the H5 workbench's viewport-relative lengths using the actual
// content viewport. The host status and gesture bars are counted once.
export function nativeWorkbenchMetrics(width: number, height: number, top: number, bottom: number, title?: string, compact = false) {
  const usable = Math.max(0, height - top - bottom)
  const clamp = (min: number, value: number, max: number) => Math.max(min, Math.min(max, value))
  const inset = compact ? 16 : clamp(14, width * .04, 24)
  return {
    '--mobile-header-title-size': title || (compact || width > 0 && width <= 360 ? '18px' : '20px'),
    '--mobile-header-padding-top': top + (compact ? 12 : 20) + 'px',
    '--mobile-header-padding-left': inset + 'px',
    '--mobile-header-padding-right': inset + 'px',
    '--mobile-workspace-inset': inset + 'px',
    '--mobile-workspace-card-padding': compact ? '12px' : clamp(14, width * .036, 20) + 'px',
    '--mobile-login-top': top + clamp(24, usable * .08, 88) + 'px',
    '--mobile-login-block-gap': compact ? '20px' : clamp(20, usable * 3.5 / 100, 32) + 'px',
    '--mobile-auth-art-top': top + 'px',
    '--mobile-auth-art-width': Math.min(width * .46, 244) + 'px',
    '--mobile-auth-art-height': Math.min(width * .46, 244) * 2 / 3 + 'px'
  }
}

export function nativeMenuRowStyle(last = false) {
  // #ifdef APP && VUE3-VAPOR
  return nativeInsetRowStyle(56, 10, last ? 0 : 1)
  // #endif
}

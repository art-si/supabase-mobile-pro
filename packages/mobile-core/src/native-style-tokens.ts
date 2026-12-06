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

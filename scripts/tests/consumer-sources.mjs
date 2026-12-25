import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Inspect application-owned sources only, including locally checked-out submodules. */
export function consumerMatches(pattern) {
  const modules = join(import.meta.dirname, '../../modules')
  const matches = []
  if (!existsSync(modules)) return matches
  for (const app of readdirSync(modules)) {
    const root = join(modules, app, 'src')
    if (!existsSync(root)) continue
    for (const path of readdirSync(root, { recursive: true })) {
      if (!/\.(?:ts|uts|vue|uvue)$/.test(path) || /^(?:_mobile-core|vendor|uni_modules)[\\/]/.test(path)) continue
      if (pattern.test(readFileSync(join(root, path), 'utf8'))) matches.push(join(app, 'src', path))
    }
  }
  return matches
}

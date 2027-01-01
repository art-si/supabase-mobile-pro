import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { getApplications } from './modules.mjs'

const core = resolve(import.meta.dirname, '../packages/mobile-core/src')
const generated = new Set(['_mobile-core', 'node_modules', 'dist', 'build', '.git'])
const nativeText = /\.(?:[cm]?[jt]sx?|u?vue|[ue]ts|s?css|html|json5?|xml|plist|txt|java|kt|md)$/i
const uiText = /\.(?:vue|ts|scss|json)$/

// Font subsets follow the profiles selected by consumers, including new
// checkouts. Never walk Note's source or a copied _mobile-core directory.
export function fontApplicationSources(profile, applications = getApplications().values()) {
  const folders = []
  for (const app of applications) {
    if (app.alias === 'note') continue
    if (!app.present) {
      if (app.registered) console.warn('Font source unavailable in this checkout: ' + app.name)
      continue
    }
    const recipe = join(app.cwd, 'mobile-x.json')
    if (!existsSync(recipe)) continue
    const { nativeTypography } = JSON.parse(readFileSync(recipe, 'utf8').replace(/^\uFEFF/, ''))
    if (nativeTypography === profile) folders.push(join(app.cwd, 'src'))
  }
  return folders
}

export function collectFontHan(profile, characters, sources = fontApplicationSources(profile)) {
  const native = profile === 'noto-sc'
  const include = native ? nativeText : uiText
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) {
        if (generated.has(entry.name) || (!native && ['assets', 'static'].includes(entry.name))) continue
        walk(path)
      } else if (entry.isFile() && include.test(entry.name)) {
        for (const char of readFileSync(path, 'utf8').match(/\p{Script=Han}/gu) ?? []) characters.add(char)
      }
    }
  }
  for (const directory of sources) walk(directory)
  walk(core)
}

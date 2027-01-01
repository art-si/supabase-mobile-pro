import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { weixinPageBack } from './mobile-page-back.mjs'

export function registeredPages(manifest) {
  const groups = manifest.subPackages ?? manifest.subpackages ?? []
  return [
    ...manifest.pages.map(page => ({ route: page.path, path: page.path })),
    ...groups.flatMap(group => group.pages.map(page => ({
      route: group.root.replace(/\/$/, '') + '/' + page.path, path: page.path
    })))
  ]
}

export function readMobilePageManifest(root) {
  const file = join(root, 'pages.json')
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  try {
    return JSON.parse(text)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    // Uni page manifests may include comments and platform guards.
    const { parseConfigFileTextToJson } = createRequire(import.meta.url)('typescript')
    const parsed = parseConfigFileTextToJson(file, text)
    if (parsed.error) throw error
    return parsed.config
  }
}

export function readMobilePages(root) {
  return registeredPages(readMobilePageManifest(root))
}

// Generate link aliases from this application's registered pages only. Never
// guess a target for an ambiguous spelling or shadow an actual page.
function pageAliases(pages) {
  const registered = new Set(pages.map(page => page.route))
  const candidates = new Map()
  for (const { route } of pages) {
    if (route.includes('/modules/')) continue
    const slash = route.lastIndexOf('/') + 1
    const leaf = route.slice(slash)
    if (!/^[A-Z][A-Za-z0-9]*$/.test(leaf)) continue
    const old = route.slice(0, slash) + leaf.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
    if (!registered.has(old)) candidates.set(old, candidates.has(old) ? null : route)
  }
  const aliases = [...candidates].filter(([, target]) => target)
  return aliases.length ? JSON.stringify(Object.fromEntries(aliases)).replaceAll('<', '\\u003c') : ''
}

// The standalone page-container plugin works with the "path" field in pages.json.
// Resolve the physical file (including the package root) before passing that field to it.
export function weixinAppPages(root) {
  const plugin = weixinPageBack(root)
  const pages = readMobilePages(root)
  const files = new Map(pages.map(({ route, path }) => [resolve(root, route), resolve(root, path)]))
  const aliases = pageAliases(pages)
  return {
    ...plugin,
    transform(source, id) {
      const extension = id.match(/\.u?vue$/)?.[0]
      if (!extension) return
      const file = resolve(id.slice(0, -extension.length))
      if (file === resolve(root, 'App')) {
        if (!aliases || /\bonPageNotFound\b/.test(source)) return
        const setup = /<script\b[^>]*\bsetup\b[^>]*>/
        if (!setup.test(source)) return
        return source.replace(setup, tag => tag +
          "\nimport { onPageNotFound as onMissingMobilePage } from '@dcloudio/uni-app'\n" +
          "import { restoredPageUrl } from '@mobile-core/page-alias'\n" +
          'onMissingMobilePage(({ path, query }) => {\n' +
          '  const url = restoredPageUrl(' + aliases + ', path, query)\n' +
          '  if (url) uni.redirectTo({ url })\n' +
          '})\n')
      }
      const path = files.get(file)
      if (path) return plugin.transform(source, path + extension)
    }
  }
}

// Keep the query byte-for-byte, including OAuth state and encoded return URLs.
export function h5PageRedirect(root) {
  if (!existsSync(join(root, 'pages.json'))) return ''
  const aliases = pageAliases(readMobilePages(root))
  if (!aliases) return ''
  return '(()=>{const h=location.hash;if(!h.startsWith("#/"))return;const k=h.split("?")[0],p=' +
    aliases + '[k.slice(2)];if(typeof p==="string")history.replaceState(history.state,"","#/"+p+h.slice(k.length))})()'
}

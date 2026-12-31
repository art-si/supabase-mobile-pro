import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

// Same licensed glyphs as the Web login. Config chooses among the packaged
// icons at runtime; a neutral, transparent glyph lets the Mobile Pro theme
// style its backplate without a permanent accent or a remote image request.
const root = path.resolve(import.meta.dirname, '../packages/mobile-core/src')
const web = process.argv[2]
if (!web) throw new Error('Usage: node scripts/sync-auth-icons.mjs <Web checkout>')
const webRequire = createRequire(path.resolve(web, 'package.json'))
const presets = readFileSync(path.resolve(web, 'src/utils/supabase/auth-channels.ts'), 'utf8').split('export function isSupportedAuthProvider')[0]
const names = [...new Set([...presets.matchAll(/icon:\s*'(ri:[a-z0-9-]+)'/g)].map(match => match[1]))]
if (!names.length) throw new Error('No Web provider presets found')
const { icons, width, height } = webRequire('@iconify-json/ri/icons.json')
const { chromium } = webRequire('@playwright/test')
const target = path.join(root, 'static/auth-icons')
mkdirSync(target, { recursive: true })
const registry = {}
const paths = {}
const browser = await chromium.launch({ ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) })
try {
  const page = await browser.newPage({ viewport: { width: 96, height: 96 } })
  for (const name of names) {
    const id = name.slice(3)
    const glyph = icons[id]
    if (!glyph?.body || /<script|href=|<image/i.test(glyph.body)) throw new Error('Unsupported Web provider icon: ' + name)
    // Harmony tints the same single-fill Remix Icon paths as the H5 masks.
    // Keep the PNG fallback for glyphs with transforms, layers or a different viewBox.
    const pathData = glyph.body.match(/^<path fill="currentColor" d="([MLHVCSQTAZmlhvcsqtaz0-9+.,e\s-]+)"\/>$/)
    if (width === 24 && height === 24 && Object.keys(glyph).length === 1 && pathData) paths[name] = pathData[1]
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" style="color:#6c7b91">' + glyph.body + '</svg>'
    await page.setContent('<style>html,body{margin:0;background:none}svg{display:block}</style>' + svg)
    await page.screenshot({ path: path.join(target, id + '.png'), omitBackground: true })
    registry[name] = id
  }
  writeFileSync(path.join(root, 'assets/icons/auth/auth-icons.json'), JSON.stringify(registry, null, 2) + '\n')
  writeFileSync(path.join(root, 'assets/icons/auth/auth-icon-paths.json'), JSON.stringify(paths, null, 2) + '\n')
} finally {
  await browser.close()
}

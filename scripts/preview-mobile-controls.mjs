import { cpSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'

// An isolated consumer of the real starter, with no routes or test identities
// added to any app. Use an installed consumer for the locked Uni toolchain.
const root = resolve(import.meta.dirname, '..')
const glass = process.argv[2] === 'glass'
const target = glass ? 'h5' : process.argv[2] || 'h5'
const nativeGlass = process.argv.includes('--glass')
if (nativeGlass && !['app-android','app-harmony'].includes(target)) throw Error('Use glass for H5, app-android --glass or app-harmony --glass')
const platforms = ['h5', 'mp-weixin', 'app-android', 'app-harmony', 'web', 'x-mp-weixin']
if (!platforms.includes(target)) throw Error('Expected one of ' + platforms.join(', '))
const dependency = resolve(root, process.argv.slice(3).find(arg => !arg.startsWith('--')) || 'modules/supabase-mobile-workspace', 'node_modules')
if (!existsSync(join(dependency, 'supabase-mobile-pro/package.json')))
  throw Error('Provide a consumer with its pinned Pro dependency installed.')
const parent = join(root, 'artifacts/controls')
mkdirSync(parent, { recursive: true })
const app = mkdtempSync(join(parent, target + '-'))
cpSync(join(root, 'templates/starter'), app, { recursive: true })
symlinkSync(realpathSync(dependency), join(app, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'mobile-controls-preview', type: 'module', private: true }))
const manifest = join(app, 'src/manifest.json')
const config = JSON.parse(readFileSync(manifest, 'utf8'))
config.name = '控件预览'
config['mp-weixin'].appid = 'touristappid'
config.uniStatistics = { enable: false }
writeFileSync(manifest, JSON.stringify(config, null, 2))
if (nativeGlass) {
  // Native link examples use the same device bridge as the Workspace gallery.
  const profile = join(app, 'mobile-x.json')
  const options = JSON.parse(readFileSync(profile, 'utf8'))
  writeFileSync(profile, JSON.stringify({ ...options, nativeLinks: true }, null, 2))
}
const fixture = nativeGlass ? 'MobileNativeGlass.vue' : glass ? 'MobileGlass.vue'
  : target === 'h5' && process.argv.includes('--business') ? 'MobileBusinessGlass.vue' : 'MobileControls.vue'
if (!process.argv.includes('--starter')) {
  const page = target === 'h5' && process.argv.includes('--example')
    ? join(root, 'examples/pages/Home.vue')
    : join(import.meta.dirname, 'fixtures', fixture)
  const home = join(app, 'src/pages/home')
  copyFileSync(page, join(home, 'index.vue'))
  if (nativeGlass || page === join(import.meta.dirname, 'fixtures/MobileGlass.vue')) {
    mkdirSync(join(home, 'glass'), { recursive: true })
    copyFileSync(join(import.meta.dirname, 'fixtures/glass/react-documentation.ts'), join(home, 'glass/react-documentation.ts'))
  }
}
const cli = join(root, 'scripts/mobile-cli.mjs')
const classic = ['h5', 'mp-weixin'].includes(target)
// A one-shot build lets a serial runner release the compiler before browser checks.
const serve = glass && !process.argv.includes('--build')
const args = serve ? ['uni', '-p', 'h5', '--host', '127.0.0.1', '--port', '18774'] : classic ? ['uni', 'build', '-p', target] : ['x', 'build', target.replace(/^x-/, '')]
const out = join(app, 'dist', target)
console.log('Preview project:', app)
const result = spawnSync(process.execPath, [cli, ...args], {
  cwd: app, stdio: 'inherit',
  env: { ...process.env, MOBILE_PRO_ROOT: root, UNI_OUTPUT_DIR: out }
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)
if (classic && !serve) console.log('Preview output:', out)

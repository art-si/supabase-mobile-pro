import { cpSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'

// An isolated consumer of the real starter, with no routes or test identities
// added to any app. Use an installed consumer for the locked Uni toolchain.
const root = resolve(import.meta.dirname, '..')
const glass = process.argv[2] === 'glass'
const target = glass ? 'h5' : process.argv[2] || 'h5'
const platforms = ['h5', 'mp-weixin', 'app-android', 'app-harmony', 'web', 'x-mp-weixin']
if (!platforms.includes(target)) throw Error('Expected one of ' + platforms.join(', '))
const dependency = resolve(root, process.argv[3] || 'modules/supabase-mobile-workspace', 'node_modules')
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
const main = join(app, 'src/App.vue')
writeFileSync(main, readFileSync(main, 'utf8')
  .replace('</style>', "@include workbench.interactions('.appearance-host');\n</style>"))
copyFileSync(join(import.meta.dirname, glass ? 'fixtures/mobile-glass.vue' : 'fixtures/mobile-controls.vue'), join(app, 'src/pages/home/index.vue'))
const cli = join(root, 'scripts/mobile-cli.mjs')
const classic = ['h5', 'mp-weixin'].includes(target)
const args = glass ? ['uni', '-p', 'h5', '--host', '127.0.0.1', '--port', '18774'] : classic ? ['uni', 'build', '-p', target] : ['x', 'build', target.replace(/^x-/, '')]
const out = join(app, 'dist', target)
console.log('Preview project:', app)
const result = spawnSync(process.execPath, [cli, ...args], {
  cwd: app, stdio: 'inherit',
  env: { ...process.env, MOBILE_PRO_ROOT: root, UNI_OUTPUT_DIR: out }
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)
if (classic && !glass) console.log('Preview output:', out)

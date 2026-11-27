import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const pro = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const [driverArgument, packagesArgument] = process.argv.slice(2)
if (!driverArgument || !packagesArgument) throw Error('Pass the Driver checkout and locked node_modules directory.')
const driver = resolve(driverArgument)
const core = join(pro, 'packages/mobile-core/src')
const app = join(driver, 'src')
const pilot = join(driver, 'experiments/uni-app-x')
const project = join(pilot, 'project')
const origins = []
const seen = new Map()

function save(name, value) {
  const target = join(project, name)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, value)
}

function include(raw) {
  const file = [raw, raw + '.ts', raw + '.scss', raw + '.vue'].find(p => existsSync(p) && extname(p))
  if (!file) throw Error('Unresolved project module ' + raw)
  const shared = file.startsWith(core + sep)
  if (!shared && !file.startsWith(app + sep)) throw Error('Outside staged source roots ' + file)
  const modulePath = relative(shared ? core : app, file).split(sep).join('/')
  const target = (shared ? 'shared/' : '') + modulePath.replace(/\.vue$/, '.uvue')
  if (seen.has(file)) return seen.get(file)
  seen.set(file, target)
  const original = readFileSync(file, 'utf8')
  let transformed = original.replace(/((?:\bfrom\s+|\bimport\s*|@use\s+))(['"])([^'"\n]+)\2/g, (all, start, quote, name) => {
    let absolute
    if (name.startsWith('@mobile-core/')) absolute = join(core, name.slice('@mobile-core/'.length))
    else if (name.startsWith('@/')) absolute = join(app, name.slice(2))
    else if (name.startsWith('.')) absolute = resolve(dirname(file), name)
    else return all
    const dependency = include(absolute)
    let link = relative(dirname(target), dependency).split(sep).join('/')
    if (!link.startsWith('.')) link = './' + link
    if (!extname(name)) link = link.replace(/\.ts$/, '')
    return start + quote + link + quote
  })
  if (modulePath === 'api/supabase.ts') {
    const pattern = /export const SUPABASE_URL =[\s\S]*?export const SUPABASE_KEY = import\.meta\.env\.VITE_SUPABASE_KEY/
    if (!pattern.test(transformed)) throw Error('Driver transport config changed; re-audit the fixture binding.')
    transformed = transformed.replace(pattern, "export const SUPABASE_URL = 'http://127.0.0.1:9456'\nexport const SUPABASE_KEY = 'local-fixture-only'")
  }
  origins.push({ source: (shared ? 'Pro/' : 'Driver/') + modulePath, target, sha256: createHash('sha256').update(original).digest('hex') })
  save(target, transformed)
  return target
}

include(join(app, 'pages/login/index.vue'))
include(join(app, 'pages/home/index.vue'))
for (const name of ['app.ts', 'components/MobileField.vue', 'components/MobileConfirmDialog.vue', 'styles/global.scss', 'styles/workspace.scss', 'styles/grouped-list.scss', 'styles/control-reset.scss']) include(join(core, name))
for (const name of ['main.ts','App.uvue','pages.json','manifest.json','pages/pro-checks/index.uvue']) {
  if (name === 'manifest.json') {
    const manifest = JSON.parse(readFileSync(join(pilot, 'template', name), 'utf8'))
    manifest.appid = JSON.parse(readFileSync(join(app, 'manifest.json'), 'utf8')).appid
    save(name, JSON.stringify(manifest, null, 2) + '\n')
  } else save(name, readFileSync(join(pilot, 'template', name)))
}
save('index.html', readFileSync(join(driver, 'index.html'), 'utf8').replace('/src/main.ts', '/main.ts'))
save('static/favicon.svg', readFileSync(join(app, 'static/favicon.svg')))
for (const dependency of ['@wot-ui/ui','pinia']) {
  const moduleFolder = join(project, 'node_modules', dependency)
  const locked = realpathSync(join(packagesArgument, dependency))
  mkdirSync(dirname(moduleFolder), { recursive: true })
  if (!existsSync(moduleFolder)) symlinkSync(locked, moduleFolder, process.platform === 'win32' ? 'junction' : 'dir')
}
const head = repo => execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
writeFileSync(join(pilot, 'sources.json'), JSON.stringify({ pro: head(pro), driver: head(driver), files: origins }, null, 2) + '\n')
console.log('Prepared ' + origins.length + ' real source modules in ' + project)

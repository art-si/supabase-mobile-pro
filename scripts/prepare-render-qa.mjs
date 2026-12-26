// Build the same guest state for all renderers without the consumer's local
// credentials or published assets. Native host assembly stays with each SDK.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { runMobileX } from './mobile-x.mjs'

const pro = resolve(import.meta.dirname, '..')
const app = join(pro, 'modules/supabase-mobile-fishing')
const parent = join(pro, 'artifacts/render-check')
mkdirSync(parent, { recursive: true })
const stage = mkdtempSync(join(parent, 'build-'))
console.log('QA project', stage)
for (const name of ['src', 'scripts', 'assets', 'x', 'supabase/functions/_shared', 'harmony-configs',
  'vite.config.ts', 'tsconfig.json', 'index.html', 'package.json', 'mobile-x.json']) {
  cpSync(join(app, name), join(stage, name), {
    recursive: true, filter: path => basename(path) !== '_mobile-core' && !basename(path).startsWith('.env')
  })
}
symlinkSync(join(app, 'node_modules'), join(stage, 'node_modules'), 'junction')
for (const key of Object.keys(process.env)) if (key.startsWith('VITE_')) delete process.env[key]
process.env.MOBILE_PRO_ROOT = pro
delete process.env.MOBILE_PRO_QA_DOCK
const h5 = join(stage, 'h5')
execFileSync(process.execPath, [join(pro, 'scripts/mobile-cli.mjs'), 'uni', 'build', '-p', 'h5', '--outDir', h5],
  { cwd: stage, stdio: 'inherit', env: { ...process.env, UNI_OUTPUT_DIR: h5 } })
console.log('MOBILE_RENDER_H5=' + h5)
// Only for the isolated, network-disabled QA hosts. Never request a production map key.
process.env.AMAP_HARMONY_API_KEY = 'offline-qa-no-maps'
process.env.MOBILE_PRO_QA_DOCK = basename(stage)
try {
  for (const platform of ['app-android', 'app-harmony']) await runMobileX(stage, ['build', platform])
} finally {
  delete process.env.MOBILE_PRO_QA_DOCK
}

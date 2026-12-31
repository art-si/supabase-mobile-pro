import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const read = (app, file) => readFileSync(new URL('../../modules/supabase-mobile-' + app + '/' + file, import.meta.url), 'utf8')
const workspace = file => read('workspace', file)
const startup = new URL('../../modules/supabase-mobile-workspace/src/utils/deployment/workspace-startup.ts', import.meta.url)
const source = ts.transpileModule(readFileSync(startup, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
}).outputText
const registry = {}
Function('require', 'exports', source)(createRequire(startup), registry)
const { startupApp, startupApps } = registry
const aliases = ['driver', 'shipper'].map(code => ({ ...startupApp(code), code }))

test('workspace entry titles use app names while aliases select the same bundled artwork', () => {
  for (const id of ['tms-driver','tms-shipper','smis','fishing']) {
    const record = startupApp(id)
    assert.equal(record.name, JSON.parse(read(id, 'src/manifest.json')).name)
    assert.ok(workspace('src/static/brand/' + record.file).length)
  }
  for (const { code } of aliases) assert.equal(startupApp(code), startupApp('tms-' + code))
  assert.equal(startupApp('driver').name, 'TMS司机端')
  const driver = startupApp('driver').name
  assert.equal(JSON.parse(read('tms-driver', 'mobile-x.json')).manifest.name, driver)
  assert.equal(JSON.parse(read('tms-driver', 'src/manifest.json')).h5.title, driver)
  assert.ok(read('tms-driver', 'index.html').includes('<title>' + driver + '</title>'))
  assert.equal(startupApp('https://example.invalid/'), undefined)
})

test('the initial tab icon follows the requested app and resets on return', () => {
  const html = workspace('index.html')
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
    .replace('/* workspace-startup-apps */ []', () => JSON.stringify([...startupApps, ...aliases]))
  const icon = { href: './static/brand/highseas-workspace.png' }
  const title = {}
  const startup = { querySelector: () => title, dataset: {}, style: { setProperty() {} } }
  const document = { getElementById: () => startup, querySelector: () => icon, baseURI: 'https://workspace.invalid/' }
  const location = { hash: '#/pages/home/index?app=driver' }
  let update
  const window = { addEventListener: (name, listener) => { if (name === 'hashchange') update = listener } }
  class Observer { observe() {} }
  Function('document', 'window', 'location', 'MutationObserver', script)(document, window, location, Observer)
  assert.equal(title.textContent, 'TMS司机端')
  assert.equal(document.title, title.textContent)
  assert.equal(icon.href, './static/brand/entry-driver.png')
  for (const entry of [...startupApps, ...aliases]) {
    location.hash = '#/pages/home/index?app=' + entry.code
    update()
    assert.equal(icon.href, './static/brand/' + entry.file)
    assert.equal(icon.type, entry.file.endsWith('.svg') ? 'image/svg+xml' : 'image/png')
  }
  for (const hash of ['#/pages/home/index?app=unknown', '#/pages/home/index']) {
    location.hash = hash
    update()
    assert.equal(icon.href, './static/brand/highseas-workspace.png')
    assert.equal(icon.type, 'image/png')
  }
})

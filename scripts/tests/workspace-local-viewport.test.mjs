import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const host = 'http://workspace.localhost:5176'
const origin = 'http://platform.workspace.localhost:5176'
const read = file => readFileSync(new URL('../../packages/mobile-core/src/' + file, import.meta.url), 'utf8')
function load(window, env) {
  const modules = {}
  for (const file of ['workspace-preview', 'application-directory', 'workspace-sso']) {
    const source = read(file+'.ts').replaceAll('import.meta.env', 'env')
    const output = ts.transpileModule(source, { compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ESNext } })
    const exports = modules['./'+file] = {}
    runInNewContext(output.outputText, { env, window, URL, exports, require: path => modules[path] })
  }
  return { directory: modules['./application-directory'], sso: modules['./workspace-sso'] }
}

test('only the explicitly built local child may use the development directory and loopback addresses', () => {
  const window = {location:new URL(origin)}
  const local = load(window, { DEV:false, MODE:'development', VITE_MOBILE_LOCAL_WORKSPACE_BUILD:'1' }).directory
  const standard = load(window, { DEV:false, MODE:'development' }).directory
  const url = directory => directory.parseApplicationDirectory([{available:true,code:'platform',baseUrl:'http://localhost:5175/'}])[0].url
  for (const app of ['platform','tms','vms']) {
    window.location = new URL(origin.replace('platform',app))
    assert.equal(local.directoryRequest().p_environment, 'development')
    assert.equal(url(local), 'http://localhost:5175/')
    assert.equal(standard.directoryRequest().p_environment, 'production')
    assert.equal(url(standard), '')
  }
  window.location = new URL('https://platform.workspace.localhost.example.invalid')
  assert.equal(local.directoryRequest().p_environment, 'production')
  assert.equal(url(local), '')
})

test('same-site preview keeps separate origins, an exact hub, and one port', () => {
  const window = { location:new URL(host), addEventListener(){}, removeEventListener(){} }
  const { sso } = load(window, { DEV:true })
  const open = destination => sso.openWorkspaceApp({
    frame:{contentWindow:{}}, destination, app:'platform', api:'https://qa.invalid/', trustedOrigin:destination,
    isCurrent:()=>true, readAccess:()=>assert.fail('Navigation alone cannot request credentials')
  })
  assert.equal(typeof open(origin),'function')
  assert.equal(open(host),null)
  assert.equal(open(origin.replace('5176','5177')),null)
  assert.equal(open(origin.replace('platform','unknown')),null)
  const child = load({location:new URL(origin)}, {DEV:false,VITE_MOBILE_LOCAL_WORKSPACE_BUILD:'1'}).sso
  assert.equal(child.workspaceReturnLocation(host),host+'/')
  assert.equal(child.workspaceReturnLocation(host.replace('5176','5177')),'')
  assert.equal(child.workspaceReturnLocation(host.replace('workspace.','')),'')
  assert.equal(child.workspaceReturnLocation(host.replace('localhost','localhost.example.invalid')),'')
})

test('Pages binds the frame to the bundled app, exact directory, and top-level workbench', () => {
  const base = 'https://example.test/mobile/'
  const env = { DEV:false, VITE_MOBILE_WORKSPACE_URL:base, VITE_WORKSPACE_PAGES_APPS:'platform,tms' }
  const window = { location:new URL(base), addEventListener(){}, removeEventListener(){} }
  window.top = window.parent = window
  const { sso } = load(window, env)
  const open = destination => sso.openWorkspaceApp({
    frame:{contentWindow:{}}, destination, app:'platform', api:'https://qa.invalid/', trustedOrigin:window.location.origin,
    isCurrent:()=>true, readAccess:()=>assert.fail('Navigation alone cannot request credentials')
  })
  const app = base + 'apps/platform/'
  assert.equal(typeof open(app),'function')
  assert.equal(sso.bundledAppUrl('unlisted'),'')
  assert.equal(open(base+'apps/tms/'),null)
  assert.equal(open(app+'?redirect=other'),null)
  assert.equal(open(base+'platform/'),null)
  window.location = new URL('/other/',base)
  assert.equal(open(app),null)
  assert.equal(sso.fromWorkspace(window.location.origin),false)
})

for (const app of ['tms-driver', 'fishing']) test(app + ' preview matches its own build and returns to the hub without becoming an SSO target', () => {
  const destination = 'http://' + app + '.workspace.localhost:5176'
  const window = { location:new URL(destination) }
  const env = { DEV:false, VITE_MOBILE_LOCAL_WORKSPACE_BUILD:'1', VITE_MOBILE_LOCAL_WORKSPACE_APP:app }
  const child = load(window, env)
  assert.equal(child.sso.workspaceReturnLocation(host),host+'/')
  for (const other of [destination.replace(app,'tms-shipper'), destination.replace('http:','https:')]) {
    window.location = new URL(other)
    assert.equal(child.sso.isLocalWorkspacePreview(),false)
  }
  window.location = new URL(host)
  assert.equal(load(window,{ DEV:true }).sso.openWorkspaceApp({
    frame:{contentWindow:{}}, destination, app, api:'https://qa.invalid/', trustedOrigin:destination,
    isCurrent:()=>true, readAccess:()=>assert.fail('Independent clients sign in separately'),
  }),null)
})

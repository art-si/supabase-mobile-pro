import { clients, management } from '../workspace-clients.mjs'
import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { createMobileOAuth } from '../../packages/mobile-core/src/api/auth/mobile-oauth.ts'

const host = 'http://workspace.localhost:5176'
const origin = 'http://platform.workspace.localhost:5176'
test('OAuth accepts only the configured workspace preview root in development', t => {
  t.after(() => { delete globalThis.window })
  const redirect = host + '/'
  const supports = (location, options = {}) => {
    globalThis.window = { location: new URL(location), isSecureContext: true, crypto }
    return createMobileOAuth({
      app: 'workspace', dev: true, redirect, endpoint: 'https://auth.example.test',
      publicKey: 'sb_publishable_example', ...options,
    }).supportsMobileOAuth()
  }
  assert.ok(supports(redirect))
  assert.ok(!supports(redirect, { dev: false }))
  assert.ok(!supports(redirect, { app: 'platform' }))
  assert.ok(!supports('http://workspace.localhost:5177/'))
  assert.ok(!supports(redirect, { redirect: 'http://localhost:5176/' }))
  for (const url of [origin + '/', host + '/other/', 'http://workspace.localhost.example.test:5176/']) {
    assert.ok(!supports(url, { redirect: url }))
  }
})

const read = file => coreSource(file)
function load(window, env, uni = {}, preview = true) {
  const modules = {}
  for (const file of ['api-values', 'workspace-preview', 'workspace-delivery', 'application-directory', 'workspace-sso', 'application-navigation']) {
    const source = read(file+'.ts').replaceAll('import.meta.env', 'env')
      .replace(/\/\/ #ifdef (?:APP-\w+|MP-WEIXIN)[\s\S]*?\/\/ #endif/g, '')
    const output = ts.transpileModule(source, { compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ESNext } })
    const exports = modules['./'+file] = {}
    runInNewContext(output.outputText, {
      ...(preview ? { __MOBILE_PREVIEW_HOSTS__: management, __MOBILE_PREVIEW_CLIENTS__: clients } : {}),
      env, window, uni, history:window.history, URL, URLSearchParams, exports, require: path => modules[path],
      crypto, MessageChannel, clearTimeout, setTimeout, document: { documentElement: { classList: { add() {} } } }
    })
  }
  return { directory: modules['./application-directory'], sso: modules['./workspace-sso'], navigation: modules['./application-navigation'] }
}

test('standalone navigation uses the configured workbench and an app-provided hash', () => {
  const assigned = []
  const alerts = []
  const window = { location: { assign: url => assigned.push(url) } }
  window.parent = window
  const env = {
    VITE_MOBILE_WORKSPACE_ORIGIN: 'https://example.test',
    VITE_MOBILE_WORKSPACE_URL: 'https://example.test/mobile/',
    VITE_MOBILE_WORKSPACE_RETURN_URL: 'https://example.test/return/'
  }
  const { navigation, sso } = load(window, env, { showToast: options => alerts.push(options.title) })
  const path = '/pages/home/index?next=' + encodeURIComponent('目录 a&b')
  navigation.openWorkspacePage(path)
  assert.equal(assigned.pop(), 'https://example.test/mobile/#' + path)
  assert.equal(sso.configuredWorkspaceReturn(), 'https://example.test/return/')
  for (const foreign of ['https://other.test/', 'https://invalid@example.test/', 'https://example.test/?redirect=1']) {
    env.VITE_MOBILE_WORKSPACE_URL = env.VITE_MOBILE_WORKSPACE_RETURN_URL = foreign
    navigation.openWorkspacePage(path)
    assert.equal(assigned.pop(), 'https://example.test/#' + path)
    assert.equal(sso.configuredWorkspaceReturn(), '')
  }
  for (const invalid of ['', 'http://example.test', 'https://example.test/path/', 'https://example.test/#']) {
    env.VITE_MOBILE_WORKSPACE_ORIGIN = invalid
    navigation.openWorkspacePage(path)
    assert.equal(assigned.length, 0)
    assert.equal(alerts.pop(), '请先配置移动工作台地址')
  }
})

test('a launch marker cannot authorize a parent or trigger top-level navigation', () => {
  const changes = []
  const window = {
    parent: { postMessage: () => assert.fail('Unverified parent') },
    history: { state: 'current', replaceState: (state, title, url) => changes.push([state, url]) },
    location: new URL('https://child.test/app/?workspaceLaunch=1&lang=zh#/pages/home/index')
  }
  const { navigation, sso } = load(window, { VITE_MOBILE_WORKSPACE_ORIGIN: 'https://example.test' })
  assert.ok(sso.hasWorkspaceLaunch())
  assert.equal(navigation.workspaceFrameOrigin(), '')
  navigation.openWorkspacePage('/pages/home/index', { type: 'open' })
  sso.removeWorkspaceMarker()
  assert.deepEqual(changes, [['current', '/app/?lang=zh#/pages/home/index']])
})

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

test('the local workbench opens MDM only on the matching preview host and port', () => {
  const window = { location:new URL(host), addEventListener(){}, removeEventListener(){} }
  const mdm = new URL('/__workspace-local/mdm/', origin.replace('platform', 'mdm'))
  const { sso } = load(window, { DEV:true })
  const frame = {contentWindow:{}}
  const open = (target, app='mdm') => sso.openWorkspaceApp({
    frame, destination:target.href, app, api:'https://qa.invalid/', trustedOrigin:target.origin,
    isCurrent:()=>true, readAccess:()=>assert.fail('Opening the frame cannot request credentials')
  })
  const close = open(mdm)
  assert.equal(typeof close, 'function')
  assert.equal(frame.src, mdm.href+'?workspaceLaunch=1')
  close()
  assert.equal(open(mdm, 'platform'), null)
  assert.equal(open(new URL(origin)), null)
  assert.equal(open(new URL(mdm.href.replace('5176','5177'))), null)
  assert.equal(open(new URL(mdm.href.replace('localhost','localhost.example.invalid'))), null)
  window.location = new URL(mdm)
  const child = load(window, {DEV:false,VITE_MOBILE_LOCAL_WORKSPACE_BUILD:'1',VITE_MOBILE_LOCAL_WORKSPACE_APP:'mdm'})
  assert.equal(child.sso.workspaceReturnLocation(host),host+'/')
  assert.equal(child.directory.directoryRequest().p_environment,'development')
  window.location = new URL(host.replace('workspace.localhost','localhost'))
  assert.equal(open(mdm), null)
})

test('a build without preview definitions cannot grant a local frame handoff', () => {
  const window = { location: new URL(host) }
  const env = { DEV: true, VITE_MOBILE_LOCAL_SOURCE_APPS: clients.join(',') }
  const { sso } = load(window, env, {}, false)
  assert.equal(sso.openWorkspaceApp({
    frame: { contentWindow: {} }, destination: origin + '/', app: 'platform',
    api: 'https://qa.invalid/', trustedOrigin: origin, isCurrent: () => true,
    readAccess: () => assert.fail('An unconfigured build cannot grant access')
  }), null)
})

test('field sessions require a mounted client, its exact preview path and the correct workbench', () => {
  const window = { location:new URL(host), addEventListener(){}, removeEventListener(){} }
  const mounted = ['smis','tms-driver','tms-shipper']
  const config = { VITE_MOBILE_LOCAL_SOURCE_APPS: [...mounted,'fishing','note'].join(',') }
  const preview = load(window, { DEV:true, ...config }).sso
  const plain = load(window, { DEV:true }).sso
  const release = load(window, { DEV:false, ...config }).sso
  for (const app of [...mounted,'fishing','note']) {
    const url = new URL('/__workspace-local/'+app+'/',origin.replace('platform',app))
    const open = (sso, destination=url.href) => sso.openWorkspaceApp({
      frame:{contentWindow:{}}, destination, app, api:'https://qa.invalid/', trustedOrigin:url.origin,
      isCurrent:()=>true, readAccess:()=>assert.fail('No token without a handshake')
    })
    assert.equal(open(plain),null)
    assert.equal(open(release),null)
    assert.equal(open(preview,url.origin+'/'),null)
    assert.equal(open(preview,url.href+'?next=other'),null)
    if (mounted.includes(app)) assert.equal(typeof open(preview),'function')
    else assert.equal(open(preview),null)
  }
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

test('packaged frames always open the child HTML document, not the host SPA fallback', () => {
  const window = { location:new URL('https://workspace.artsi.invalid/'), addEventListener(){}, removeEventListener(){} }
  window.parent=window.top=window
  const {sso}=load(window,{DEV:false,VITE_WORKSPACE_PACKAGE_TARGET:'android',VITE_MOBILE_WORKSPACE_URL:window.location.href,VITE_WORKSPACE_PAGES_APPS:'mdm'})
  assert.equal(sso.bundledAppUrl('mdm'),'https://workspace.artsi.invalid/apps/mdm/index.html')
  assert.equal(sso.bundledAppUrl('platform'),'')
})

test('a hidden, invalid or maintained workspace profile cannot grant launch access', () => {
  const {directory}=load({location:new URL('https://workspace.artsi.invalid/')},{DEV:false})
  const launch={mode:'online',status:'active',login:'shared',link:'',storeUrl:'',fallback:'online'}
  const row=mdm=>directory.parseApplicationDirectory([{code:'mdm',baseUrl:'https://example.org/',available:true,visible:true,workspace:{mdm}}])[0]
  assert.equal(row(launch).available,true)
  assert.equal(row(null).visible,false)
  assert.equal(row({...launch,status:'disabled'}).visible,false)
  assert.equal(row({...launch,status:'maintenance'}).available,false)
  assert.equal(row({...launch,mode:'standalone',login:'separate',link:'javascript://open'}).available,false)
  assert.equal(row({...launch,mode:'standalone',login:'separate',link:'example://open'}).available,true)
  assert.equal(row({...launch,mode:'standalone',link:'example://open'}).available,false)
})

test('a hosted client follows the verified shell directory without switching to packaged assets', async () => {
  const base = 'https://example.org/workspace/'
  const env = { VITE_WORKSPACE_PAGES_APPS:'mdm', VITE_MOBILE_WORKSPACE_URL:base }
  const shellOrigin = 'https://workspace.artsi.invalid'
  const destination = base + 'apps/mdm/'
  const api = 'https://qa.invalid'
  let handle
  const shell = { location:new URL(shellOrigin), addEventListener(event, fn) { if (event === 'message') handle = fn }, removeEventListener(){} }
  const parent = load(shell, { ...env, VITE_WORKSPACE_PACKAGE_TARGET:'android' })
  const child = { parent:{ postMessage(data, origin, ports) {
    assert.equal(origin, shellOrigin)
    void handle({ source:child, origin:child.location.origin, data, ports })
  } } }
  const frame = { contentWindow:child, isConnected:true }
  const stop = parent.sso.openWorkspaceApp({
    frame, destination, app:'mdm', api, trustedOrigin:new URL(base).origin,
    isCurrent:()=>true, readAccess:async ()=>'test-session-only'
  })
  child.location = new URL(frame.src + '&platform=ios')
  const hosted = load(child, env)
  assert.equal(hosted.directory.directoryRequest().p_client, 'h5')
  assert.equal(await hosted.sso.requestWorkspaceAccess({ app:'mdm', api }), 'test-session-only')
  assert.equal(hosted.directory.directoryRequest().p_client, 'android')
  assert.equal(hosted.navigation.workspaceFrameOrigin(), shellOrigin)
  const messages = []
  child.parent.postMessage = (message, origin) => messages.push({ message, origin })
  const message = { type: 'open', key: 'details' }
  hosted.navigation.openWorkspacePage('/pages/home/index', message)
  assert.deepEqual(messages, [{ message, origin: shellOrigin }])
  assert.equal(hosted.sso.bundledAppUrl('mdm'), destination)
  assert.equal(load({ location:child.location }, env).directory.directoryRequest().p_client, 'h5')
  stop()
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

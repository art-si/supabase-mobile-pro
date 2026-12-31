import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { prepareXProject } from '../mobile-x-project.mjs'
import { coreSource } from '../mobile-core-source.mjs'

const pro = resolve(import.meta.dirname, '../..')
const core = join(pro, 'packages/mobile-core')
const source = (base, name) => readFileSync(join(base, name), 'utf8').replaceAll('\r\n', '\n')
const plugin = 'uni_modules/mobile-pro-links/utssdk/'
const targets = ['app-android', 'app-harmony']
const helper = target => target === 'app-android' ? 'FileClipboard.java' : 'FileClipboard.ets'

function projectFixture(t) {
  const temp = realpathSync(tmpdir())
  const root = mkdtempSync(join(temp, 'mobile-clipboard-'))
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp)
    assert.match(basename(root), /^mobile-clipboard-[\w-]{6}$/)
    rmSync(root, { recursive: true, force: true })
  })
  const write = (name, data) => {
    const path = join(root, name)
    mkdirSync(dirname(path), { recursive:true })
    writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data))
  }
  symlinkSync(realpathSync(join(pro, 'node_modules')), join(root, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  write('package.json', { private:true, type:'module' })
  write('src/pages.json', { pages:[{ path:'pages/home' }] })
  write('src/pages/home.vue', '<template><view><text>附件</text></view></template>')
  write('src/manifest.json', { versionCode:'7', 'mp-weixin':{ appid:'fixture' } })
  write('index.html', '<script type="module" src="/src/main.ts"></script>')
  write('vite.config.ts', 'export default {}')
  return (target, option, nativeLinks = true) => {
    write('mobile-x.json', {
      platforms:[target], nativeLinks, nativeGlass:false, nativeFileClipboard:option,
      manifest:{ 'app-harmony':{ distribute:{ bundleName:'io.mobilepro.test' } } },
    })
    return prepareXProject(root, target)
  }
}

test('only boolean opt-in plus a matching links target adds clipboard sources', t => {
  const build = projectFixture(t)
  for (const target of targets) {
    const actual = build(target, true, [target])
    const path = plugin + target + '/'
    const extra = 'native/file-clipboard/' + target + '/'
    const other = targets.find(name => name !== target)
    const prefix = target === 'app-harmony' ? "import { FileClipboard } from './FileClipboard.ets'\n" : ''
    const existing = source(core, path + 'index.uts')
    const methods = source(core, extra + 'register.uts').trim()
    const entry = source(actual, path + 'index.uts')
    assert.equal(entry, prefix + existing.trimEnd() + '\n\n' + methods + '\n')
    assert.equal(source(actual, path + helper(target)), source(core, extra + helper(target)))
    // Optional local acceptance baseline. The regular consumer suite needs no archived artifacts.
    if (process.env.CLIPBOARD_REFERENCE_PRO) {
      const baseline = join(process.env.CLIPBOARD_REFERENCE_PRO, 'packages/mobile-core')
      assert.equal(entry, source(baseline, path + 'index.uts'), target + ' UTS entry differs from the approved candidate')
      assert.equal(source(actual, path + helper(target)), source(baseline, path + helper(target)))
    }
    assert.equal(source(actual, plugin + other + '/index.uts'), source(core, plugin + other + '/index.uts'))
    assert(!existsSync(join(actual, plugin + other, helper(other))))
    assert.match(source(actual, '_mobile-core/native-file-clipboard.ts'), /beginFileClipboard/)
    assert.match(source(actual, '_mobile-core/mobile-file-picker.ts'), /fromPath as mobileFileFromPath/)
    for (const method of ['begin', 'publish', 'release']) {
      assert.equal(entry.split('export function ' + method + 'FileClipboard(').length, 2)
    }
    assert.doesNotMatch(existing, /FileClipboard/)
    assert(!existsSync(join(core, path, helper(target))))
  }
  for (const [target, option, links] of [
    ['app-android', undefined, true], ['app-harmony', false, true], ['app-harmony', 'true', true],
    ['app-android', true, ['app-harmony']], ['app-harmony', true, false],
    ['app-ios', true, true], ['web', true, true], ['mp-weixin', true, true],
  ]) {
    const actual = build(target, option, links)
    assert(!existsSync(join(actual, '_mobile-core/native-file-clipboard.ts')))
    assert(!existsSync(join(actual, '_mobile-core/native-clipboard.d.ts')))
    assert.doesNotMatch(source(actual, '_mobile-core/mobile-file-picker.ts'), /mobileFileFromPath/)
    for (const platform of targets) {
      const path = plugin + platform + '/'
      assert(!existsSync(join(actual, path, helper(platform))))
      if (links === true && target.startsWith('app-')) {
        assert.equal(source(actual, path + 'index.uts'), source(core, path + 'index.uts'))
      } else assert(!existsSync(join(actual, path + 'index.uts')))
    }
  }
})

test('native source keeps paste reads behind visible grants, bounded sizes and cancellation', () => {
  const android = source(core, 'native/file-clipboard/app-android/FileClipboard.java')
  const harmony = source(core, 'native/file-clipboard/app-harmony/FileClipboard.ets')
  assert.match(android, /paste \? manager\(a\)\.getPrimaryClip\(\) : null/)
  assert.match(android, /checkUriPermission[\s\S]*FLAG_GRANT_READ_URI_PERMISSION[\s\S]*return "denied"/)
  assert.match(android, /openAssetFileDescriptor\(uri, "r", job.signal\)/)
  assert.match(android, /setInstanceFollowRedirects\(false\)/)
  assert.match(android, /setPrimaryClip\(ClipData.newUri/)
  assert.match(harmony, /PasteButton\(\)\.onClick/)
  assert.match(harmony, /result !== PasteButtonOnClickResult\.SUCCESS[\s\S]*reject\(new Error\('denied'\)\)[\s\S]*getSystemPasteboard\(\)\.getData\(\)/)
  assert.match(harmony, /onWillDisappear[\s\S]*'cancel'/)
  assert.match(harmony, /autoRedirect: false/)
  assert.match(harmony, /MIMETYPE_PIXELMAP, pixel/)
  for (const code of [android, harmony]) {
    assert.match(code, /20 \* 1024 \* 1024/)
    assert.match(code, /16000000/)
    assert.match(code, /80000/)
    assert.doesNotMatch(code, /READ_PASTEBOARD|READ_EXTERNAL_STORAGE|MANAGE_EXTERNAL_STORAGE/)
  }
})

const output = ts.transpileModule(coreSource('native-file-clipboard.ts'), {
  compilerOptions:{ target:ts.ScriptTarget.ESNext, module:ts.ModuleKind.CommonJS },
}).outputText
class UserFacingError extends Error {}
const path = '/data/user/0/app/cache/pro-clip/clip-1.part'
const file = { name:'资料.pdf', path }
const pdf = Uint8Array.from([37,80,68,70,45,49,46,53]).buffer

function adapter({ reply, size = pdf.byteLength, bytes = pdf, publish = 'ok' }) {
  const starts = [], releases = [], writes = [], opens = [], exports = {}
  let expire
  const imports = {
    '@/uni_modules/mobile-pro-links': {
      beginFileClipboard:(id,paste,url) => { starts.push([id,paste,url]); return reply },
      releaseFileClipboard:id => releases.push(id),
      publishFileClipboard:id => { writes.push(id); return publish },
    },
    './mobile-file-picker':{ mobileFileFromPath:async (p,name,limit) => {
      assert.equal(limit, 20 * 1024 * 1024)
      opens.push(p)
      return { name, size, arrayBuffer:async () => bytes }
    } },
    './user-facing-error':{ UserFacingError },
  }
  runInNewContext(output, {
    exports, require:name => imports[name],
    setTimeout(fn, ms) { assert.equal(ms, 90000); expire = fn; return 1 },
    clearTimeout() { expire = undefined },
  })
  return { api:exports.createFileClipboard(), starts, releases, writes, opens, timeout:() => expire() }
}

test('malformed native input is rejected before any upload or publication', async () => {
  for (const [payload, message, opened] of [
    ['[]',/最多/,0], ['not-a-response',/读取失败/,0], ['[invalid',/读取失败/,0],
    [[{ ...file, name:'../a.pdf' }],/文件名/,0], [[{ ...file, name:'a\u202epdf' }],/文件名/,0],
    [[{ ...file, path:'https://example.test/a.pdf' }],/读取失败/,0],
    [[{ ...file, path:'/data/../cache/pro-clip/clip-3.part' }],/读取失败/,0],
    [[{ ...file, name:'fake.png' }],/仅支持/,1], [Array(9).fill(file),/最多/,0],
  ]) {
    const probe = adapter({ reply:typeof payload === 'string' ? payload : JSON.stringify(payload) })
    await assert.rejects(probe.api.read(() => true), message)
    assert.equal(probe.opens.length, opened)
    assert.equal(probe.releases.length, 1)
    assert.equal(probe.writes.length, 0)
  }
  const capped = adapter({ reply:JSON.stringify(Array(3).fill(file)), size:20 * 1024 * 1024 })
  await assert.rejects(capped.api.read(() => true), /合计/)
  assert.equal(capped.releases.length, 1)
})

test('cancel and timeout settle hung reads and release exactly the originating job', async () => {
  for (const timeout of [false,true]) {
    const probe = adapter({ reply:new Promise(() => {}) })
    const pending = probe.api.read(() => true)
    assert.equal(await probe.api.read(() => true), undefined)
    if (timeout) { probe.timeout(); await assert.rejects(pending,/超时/) }
    else { probe.api.cancel(); assert.equal(await pending, undefined) }
    probe.api.cancel()
    assert.equal(probe.starts.length, 1)
    assert.deepEqual(probe.releases, [probe.starts[0][0]])
    assert.equal(probe.writes.length, 0)
  }
})

import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const android = { APP: true, VUE3_VAPOR: true, APP_ANDROID: true }
const harmony = { APP: true, VUE3_VAPOR: true, APP_HARMONY: true }
const document = { accept: '.pdf,.docx', maxBytes: 20 * 1024 * 1024, nativeDocuments: true }

// Keep the target branches, file checks and cancellation logic. Only host calls are simulated.
function picker(flags, callbacks, size = 3) {
  const calls = []
  const uni = {
    ...callbacks,
    getFileSystemManager: () => ({
      getFileInfo({ filePath, success }) {
        calls.push(['stat', filePath])
        success({ size })
      },
      readFile({ filePath, success }) {
        calls.push(['read', filePath])
        success({ data: new Uint8Array([1, 2, 3]).buffer })
      }
    })
  }
  function load(id) {
    if (id === './platform') return { isAndroidApp: () => !!flags.APP_ANDROID }
    const source = coreSource(id + '.ts')
    const { outputText } = ts.transpileModule(preprocess(source, flags, { type: 'js' }), {
      compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.CommonJS }
    })
    const exports = {}
    runInNewContext(outputText, { exports, require: load, uni })
    return exports
  }
  return { select: load('./mobile-file-picker').selectMobileFile, calls }
}

test('Android asks for one document and reads its content URI lazily', async () => {
  const path = 'content://example.documents/72'
  const name = '交接单 甲.pdf'
  const { select, calls } = picker(android, {
    chooseFile({ count, type, success }) {
      assert.equal(count, 1)
      assert.equal(type, 'all')
      success({ tempFiles: [{ name, path }] })
    }
  })
  const file = await select(document)
  assert.equal(file.name, name)
  assert.equal(file.size, 3)
  assert.deepEqual(calls, [['stat', path]])
  assert.deepEqual([...new Uint8Array(await file.arrayBuffer())], [1, 2, 3])
  assert.deepEqual(calls, [['stat', path], ['read', path]])
})

test('only Harmony strips one generated prefix from a matching cache filename', async () => {
  const original = '1766000000000-6-审核.docx'
  const copy = '1767000000000-0-' + original
  for (const [flags, leaf, expected] of [[harmony, copy, original], [harmony, 'other.docx', copy], [android, copy, copy]]) {
    const path = 'file:///cache/' + leaf
    const { select, calls } = picker(flags, {
      chooseFile: ({ success }) => success({ tempFiles: { name: copy }, tempFilePaths: path })
    })
    assert.equal((await select(document)).name, expected)
    assert.deepEqual(calls, [['stat', path]])
  }
})

test('cancellation or an empty result leaves the draft untouched, permission errors remain visible', async () => {
  for (const chooseFile of [
    ({ fail }) => fail({ errCode: 1101001 }),
    ({ fail }) => fail({ errMsg: 'chooseFile:fail cancel' }),
    ({ success }) => success({ tempFiles: [], tempFilePaths: [] })
  ]) {
    const { select, calls } = picker(android, { chooseFile })
    assert.equal(await select(document), undefined)
    assert.deepEqual(calls, [])
  }
  const denied = picker(harmony, { chooseFile: ({ fail }) => fail({ errCode: 1101005 }) })
  await assert.rejects(denied.select(document), /无法读取/)
  await assert.rejects(picker(android, {}).select(document), /无法打开文件选择器/)
})

test('rejects invalid names, nonlocal paths and oversized files before reading bytes', async () => {
  for (const [path, name] of [['https://example.test/a.pdf', 'a.pdf'], ['/tmp/a.pdf', '../a.pdf'], ['/tmp/a.pdf', '']]) {
    const { select, calls } = picker(android, {
      chooseFile: ({ success }) => success({ tempFiles: [{ path, name }] })
    })
    await assert.rejects(select(document), /无法读取/)
    assert.deepEqual(calls, [])
  }
  const path = '/tmp/oversize.pdf'
  const { select, calls } = picker(harmony, {
    chooseFile: ({ success }) => success({ tempFiles: [{ path, name: 'oversize.pdf', size: 1 }] })
  }, document.maxBytes + 1)
  await assert.rejects(select(document), /20 MB/)
  assert.deepEqual(calls, [['stat', path]])
})

test('imagesOnly and callers without the opt-in still use the image picker', async () => {
  for (const options of [{ ...document, imagesOnly: true }, { accept: '.png', maxBytes: document.maxBytes }]) {
    const { select } = picker(android, {
      chooseFile: () => assert.fail('unexpected document picker'),
      showActionSheet: ({ success }) => success({ tapIndex: 1 }),
      chooseImage({ count, sourceType, success }) {
        assert.equal(count, 1)
        assert.equal(sourceType[0], 'album')
        success({ tempFilePaths: ['/tmp/photo.png'] })
      }
    })
    assert.match((await select(options)).name, /^图片-\d+\.png$/)
  }
})

test('WeChat keeps its message file picker when native documents are requested', async () => {
  const { select } = picker({ MP: true, MP_WEIXIN: true }, {
    chooseFile: () => assert.fail('unexpected native picker'),
    chooseMessageFile: ({ success }) => success({ tempFiles: [{ path: 'wxfile://tmp/42', name: '回单.pdf' }] })
  })
  assert.equal((await select(document)).name, '回单.pdf')
})

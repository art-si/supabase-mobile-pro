import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { coreSource } from '../mobile-core-source.mjs'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const source = coreSource('watchMobilePageQuery.ts')

for (const [name, flags] of Object.entries({
  H5: { H5: true },
  WeChat: { MP: true, MP_WEIXIN: true },
  Android: { APP: true, APP_ANDROID: true, VUE3_VAPOR: true },
  HarmonyOS: { APP: true, APP_HARMONY: true, VUE3_VAPOR: true },
})) {
  test(name + ' route text decodes only the layer left by the platform', () => {
    const exports = {}
    const code = ts.transpileModule(preprocess(source, flags, { type: 'js' }), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    }).outputText
    runInNewContext(code, { exports, require: () => ({}) })
    const read = exports.readPageQueryText
    const input = '  搜索 + A%20&B  '
    const encoded = encodeURIComponent(input)
    assert.equal(read(flags.H5 ? input : encoded, false), input.trim())
    assert.equal(read(encoded, true), input.trim())
    assert.equal(read('  %E0%A4%  ', true), '%E0%A4%')
    for (const invalid of [null, undefined, ['A', 'B'], {}, 5]) assert.equal(read(invalid, false), '')
  })
}

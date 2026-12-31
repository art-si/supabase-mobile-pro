import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const { preprocess } = require('@dcloudio/uni-cli-shared/lib/preprocess')
const { initScopedPreContext } = require('@dcloudio/uni-cli-shared/dist/preprocess/context')
const notice = coreSource('components/MobilePrivacyNotice.vue')
const source = notice.split('<style scoped>')[1].split('</style>')[0]

for (const platform of ['app-harmony', 'app-android', 'h5', 'mp-weixin']) {
  test(platform + ' keeps privacy links separated when the second link wraps', () => {
    const android = platform === 'app-android'
    const native = android || platform === 'app-harmony'
    const { preUVueContext, preVueContext } = initScopedPreContext(
      android ? 'app' : platform, undefined, android ? platform : undefined, native,
    )
    const flags = native ? { ...preUVueContext, VUE3_VAPOR:true } : preVueContext
    const css = preprocess(source, flags, { type:'css' })
    assert.match(css, /\.mobile-privacy__links\s*\{[^}]*flex-wrap:\s*wrap/)
    if (native) {
      assert.doesNotMatch(css, /\b(?:row-|column-)?gap\s*:/)
      assert.match(css, /\.mobile-privacy__links\s*\{[^}]*margin-right:\s*-8px/)
      assert.match(css, /\.mobile-privacy__link\s*\{[^}]*margin-top:\s*8px;[^}]*margin-right:\s*8px/)
      assert.equal(notice.match(/<MobileAction class="mobile-privacy__link"/g)?.length, 2)
    } else {
      assert.match(css, /\.mobile-privacy__links\s*\{[^}]*margin-top:\s*8px;[^}]*gap:\s*8px/)
      assert.doesNotMatch(css, /margin-right:\s*-8px/)
    }
  })
}

import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const root = new URL('../../', import.meta.url)
const screens = [
  ['directory', 'modules/supabase-mobile-workspace/src/pages/home/index.vue'],
  ['module-features', 'packages/mobile-core/src/components/directory/MobileModuleWorkbench/index.vue']
]
const targets = {
  harmony: { APP: true, APP_HARMONY: true, VUE3_VAPOR: true },
  android: { APP: true, APP_ANDROID: true, VUE3_VAPOR: true },
  browser: { H5: true },
  wechat: { MP_WEIXIN: true }
}

for (const [name, path] of screens) {
  const url = new URL(path, root)
  const skip = name === 'directory' && !existsSync(url) && 'Workspace submodule is not checked out'
  test(name + ' keeps search and tabs in one column without clipping the Harmony lens', { skip }, () => {
    const source = parse(readFileSync(url, 'utf8')).descriptor.template.content
    for (const [platform, flags] of Object.entries(targets)) {
      const template = preprocess(source, { APP_HARMONY: false, ...flags }, { type: 'html' })
      const content = template.match(/<view\b[^>]*:aria-hidden="panels\.directory\.leaving">([\s\S]*?)<MobileDirectoryTabs\b/)
      assert.ok(content, platform)
      const region = content[1].replace(/<!--[\s\S]*?-->/g, '').trim()
      const search = region.match(/<MobileSearch\b[^>]*\/>/g)
      assert.equal(search?.length, 1, platform)
      assert.ok(search[0].includes('name="' + name + '"'), platform)
      assert.match(search[0], /\bliquid\b/)
      assert.match(search[0], /\blive\b/)
      if (platform === 'harmony') assert.equal(region, search[0])
      else assert.match(region, /^<view class="search-section">\s*<MobileSearch\b[^>]*\/>\s*<\/view>$/)
    }
  })
}

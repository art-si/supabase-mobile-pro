import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { compile, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const source = coreSource('components/MobileListFooter.vue')
const template = source.slice(source.indexOf('<template>') + 10, source.indexOf('</template>'))
const render = compile(preprocess(template, { APP:true, APP_HARMONY:true, VUE3_VAPOR:true, H5:false }, { type:'html' }), {
  isCustomElement: tag => tag === 'view' || tag === 'text',
})
function footer(state) {
  return renderToString(h({
    render,
    components: {
      MobileAction: (_, { slots }) => h('button', slots.default()),
      MobileLoadingStatus: () => h('span', 'loading'),
      MobileLoadError: () => h('span', 'retry'),
    },
    setup: () => ({
      count:16, finished:false, error:'', loading:false, canLoadMore:false, reserveSpace:true,
      summaryText:'', loadingLabel:'', moreText:'', errorTitle:'', retryText:'', total:16, ...state,
    }),
  }))
}

test('the refresh placeholder retains one footer without a hidden interactive action', async () => {
  const ready = await footer({ canLoadMore:true })
  const paused = await footer({})
  const complete = await footer({ finished:true })
  for (const html of [ready, paused, complete]) assert.equal(html.match(/class="mobile-list-footer"/g)?.length, 1)
  assert.match(ready, /加载更多/)
  assert.match(paused, /aria-hidden="true"/)
  assert.doesNotMatch(paused, /button|已加载|loading/)
  assert.match(complete, /已加载全部 16 条/)
  assert.doesNotMatch(await footer({ count:0 }), /mobile-list-footer/)
  assert.doesNotMatch(await footer({ reserveSpace:false }), /mobile-list-footer/)
})

test('reserving space does not hide progress or retry', async () => {
  assert.match(await footer({ loading:true }), /loading/)
  const failed = await footer({ error:'offline' })
  assert.match(failed, /retry/)
  assert.doesNotMatch(failed, /mobile-list-footer/)
})

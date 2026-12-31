import { coreSource } from '../mobile-core-source.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { weixinPageBack } from '../mobile-page-back.mjs'

const read = file => coreSource(file)

test('Android gives overlays and stacked pages priority, then delegates a reloaded form to its visible Back button', async () => {
  const events = []
  const pages = [{}]
  const button = (label, visible = true, inert = false) => ({
    matches: () => false,
    getClientRects: () => visible ? [{}] : [],
    closest: selector => selector === '[inert]' && inert ? {} : null,
    click: () => events.push(label)
  })
  const forms = [button('hidden', false), button('inert', true, true), button('form')]
  const overlays = [button('overlay')]
  const imports = {
    './platform': {},
    './root-back': {
      closeImagePreview: async () => false,
      resetRootBack: () => events.push('reset'),
      confirmRootBack: () => { events.push('root'); return false }
    }
  }
  const exports = {}
  const { outputText } = ts.transpileModule(read('android-back.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  class Editor {
    matches(selector) { return selector.includes('textarea') }
    blur() { events.push('blur'); dom.activeElement = null }
  }
  const dom = {
    activeElement: new Editor(),
    querySelector: () => null,
    querySelectorAll: selector => selector === '[data-mobile-guard-back="true"]' ? forms : overlays
  }
  runInNewContext(outputText, {
    require: key => imports[key], exports, getCurrentPages: () => pages,
    document: dom, HTMLElement: Editor,
    getComputedStyle: () => ({ zIndex: 10 }),
    uni: {
      navigateBack: ({ complete }) => { events.push('pop'); complete() }
    }
  })
  const back = exports.createAndroidBackHandler(() => events.push('exit'))
  await back()
  assert.deepEqual(events.splice(0), ['blur', 'reset'])
  await back()
  overlays.pop()
  pages.push({})
  let close = button('drawer')
  overlays.push({ ...button('surface'), matches: selector => selector === '.mobile-sheet--vue',
    querySelector: selector => selector.endsWith('.glass-sheet-close') ? close : null })
  await back()
  close = null
  await back()
  overlays.pop()
  await back()
  pages.pop()
  await back()
  forms.pop()
  await back()
  assert.deepEqual(events, ['overlay', 'reset', 'drawer', 'reset', 'reset', 'reset', 'pop', 'reset', 'form', 'root'])
  const release = exports.bindAndroidFrameBack(canGoBack => {
    events.push(canGoBack ? 'frame-pop' : 'close-frame')
    return true
  })
  await back({ canGoBack: true })
  await back({ canGoBack: false })
  release()
  await back()
  assert.deepEqual(events.slice(-5), ['frame-pop', 'reset', 'close-frame', 'reset', 'root'])
  const frameBack = exports.createAndroidBackHandler(() => events.push('close-frame'), true)
  pages.push({})
  await frameBack()
  pages.pop()
  await frameBack()
  assert.deepEqual(events.slice(-3), ['reset', 'pop', 'close-frame'])
})

function runtime(harmony = false) {
  const pages = [{}], notices = [], scheduled = new Map()
  let now = 0, show, hide, register, lastPageBack
  const uni = {
    canIUse: () => true,
    showToast: options => notices.push(options),
    exit: () => notices.push('exit')
  }
  const imports = {
    vue: {
      ref: value => ({ value }), provide: (_, fn) => { register = fn },
      onBeforeUnmount() {}
    },
    '@dcloudio/uni-app': {
      onShow: fn => { show = fn }, onHide: fn => { hide = fn },
      onLastPageBackPress: fn => { lastPageBack = fn }
    }
  }
  function load(file) {
    const exports = {}
    const source = read(file).replaceAll('\r\n', '\n')
      .replace(/\/\/ #ifdef H5[\s\S]*?\/\/ #endif/g, '')
      .replace(harmony ? /\/\/ #ifndef APP-HARMONY\n[\s\S]*?\/\/ #endif/g :
        /\/\/ #ifdef APP-HARMONY\n[\s\S]*?\/\/ #endif/g, '')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
    })
    runInNewContext(outputText, {
      require: key => imports[key], exports, uni, getCurrentPages: () => pages, Date: { now: () => now },
      setTimeout: (fn, ms) => { scheduled.set(fn, now + ms); return fn },
      clearTimeout: fn => scheduled.delete(fn)
    })
    return exports
  }
  const api = imports['./root-back'] = load('root-back.ts')
  load('app-back.ts').useAppBack()
  return {
    api, pages, notices, uni, back: () => lastPageBack(), show: () => show(), hide: () => hide(),
    open: fn => register(fn),
    advance(ms) {
      now += ms
      for (const [fn, time] of scheduled) if (time <= now) { scheduled.delete(fn); fn() }
    }
  }
}

test('native exit needs two consecutive root backs under 2 seconds, then disarms', () => {
  const r = runtime()
  r.back()
  assert.equal(r.notices[0].title, '再按一次退出应用')
  assert.equal(r.notices[0].duration, 1800)
  r.advance(2000)
  r.back()
  r.advance(1999)
  r.back()
  r.back()
  assert.deepEqual(r.notices.map(n => n.title || n), ['再按一次退出应用', '再按一次退出应用', 'exit', '再按一次退出应用'])
})

test('background, other pages, overlays, tab changes and clock rollback break the sequence', () => {
  const r = runtime()
  r.back()
  r.hide()
  r.back()
  r.pages.push({})
  r.back()
  r.pages.pop()
  r.back()
  r.api.resetRootBack()
  r.back()
  r.pages[0] = {}
  r.back()
  r.advance(-1)
  r.back()
  assert.equal(r.notices.length, 6)
  assert.ok(!r.notices.includes('exit'))
})

test('Harmony uses an inline hint so a native toast cannot consume the second back', () => {
  const r = runtime(true)
  r.back()
  assert.equal(r.api.harmonyBackHint.value, '再按一次退出应用')
  assert.deepEqual(r.notices, [])
  r.advance(1800)
  assert.equal(r.api.harmonyBackHint.value, '')
  r.back()
  assert.deepEqual(r.notices, ['exit'])
  r.back()
  r.hide()
  assert.equal(r.api.harmonyBackHint.value, '')
})

test('WeChat consumes one layer per back, then yields to the host only for the second root back', () => {
  const r = runtime()
  const page = r.api.useWeixinPageBack()
  r.show()
  assert.ok(page.visible.value)
  const calls = []
  const closeSheet = r.open(() => { calls.push('sheet'); closeSheet() })
  const closeDialog = r.open(() => { calls.push('dialog'); closeDialog() })
  page.leave()
  page.leave()
  r.advance(0)
  assert.deepEqual(calls, ['dialog'])
  page.leave()
  r.advance(0)
  assert.deepEqual(calls, ['dialog', 'sheet'])
  assert.equal(r.notices.length, 0)
  page.leave()
  r.advance(1999)
  assert.equal(page.visible.value, false)
  assert.equal(r.notices.length, 1)
  r.advance(1)
  assert.equal(page.visible.value, true)
  page.leave()
  r.api.resetRootBack()
  assert.ok(page.visible.value)
  page.leave()
  r.hide()
  r.advance(2000)
  assert.equal(page.visible.value, false)
  r.show()
  assert.ok(page.visible.value)
})

test('WeChat leaves child navigation and unsupported hosts alone', () => {
  const r = runtime()
  r.pages.push({})
  const page = r.api.useWeixinPageBack()
  r.show()
  assert.equal(page.visible.value, false)
  const close = r.open(() => close())
  assert.ok(page.visible.value)
  page.leave()
  r.advance(0)
  assert.equal(page.visible.value, false)
  r.pages.pop()
  r.uni.canIUse = () => false
  r.show()
  page.leave()
  assert.equal(r.notices.length, 0)
})

test('only declared WeChat pages get one container, after existing scoped slots', () => {
  const root = new URL('../../templates/starter/src/', import.meta.url)
  const plugin = weixinPageBack(fileURLToPath(root))
  const source = '<script setup lang="ts"></script><template><view><template #icon>icon</template></view></template>'
  const result = plugin.transform(source, fileURLToPath(new URL('pages/home/index.vue', root)))
  assert.equal((result.match(/<page-container /g) || []).length, 1)
  assert.match(result, /<\/view>\s*<page-container/)
  assert.equal(plugin.transform(source, fileURLToPath(new URL('components/Test.vue', root))), undefined)
})

test('WeChat back interception preserves the page scroller and authored styles', () => {
  const root = new URL('../../templates/starter/src/', import.meta.url)
  const plugin = weixinPageBack(fileURLToPath(root))
  const source = '<template><view>rows</view></template><script setup>onReachBottom(load)</script>' +
    '<style scoped>.row { position: relative }</style>'
  const result = plugin.transform(source, fileURLToPath(new URL('pages/home/index.vue', root)))
  assert.match(result, /<style>page\s*\{\s*position:\s*relative\s*!important;\s*top:\s*0\s*!important;\s*\}/)
  assert.match(result, /<style scoped>\.row \{ position: relative \}<\/style>/)
  assert.match(result, /onReachBottom\(load\)/)
  assert.doesNotMatch(result, /<scroll-view|catchtouchmove|@touchmove/)
})

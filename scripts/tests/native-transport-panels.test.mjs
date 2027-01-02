import { coreSource, coreStylePaths } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { compileString } from 'sass'
import { imagePanTrack, imageZoomFrame } from '../../packages/mobile-core/src/utils/media/images/image-viewer-zoom.ts'
import { beginNativeDrag, moveNativeDrag } from '../../packages/mobile-core/src/utils/platform/native/interaction/native-drag.ts'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const root = new URL('../../', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8')
const loadPaths = [...coreStylePaths(), fileURLToPath(new URL('node_modules/', root))]

for (const client of ['shipper', 'driver']) {
  const entry = 'modules/supabase-mobile-tms-' + client + '/src/App.vue'
  const skip = !existsSync(new URL(entry, root)) && 'Consumer not checked out'
  test(client + ' applies native panel materials after grouped defaults on both renderers', { skip }, () => {
    const source = read(entry).match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]
    const optIns = source.match(/@include (?:grouped-list\.styles|appearance\.operation-pages|workspace\.(?:apply|transport-apply|glass-panels))\([^;]*\);/g)
    const css = compileString(`
      @use "grouped-list";
      @use "workspace";
      @use "business-appearance" as appearance;
      ${optIns.join('\n')}
    `, { loadPaths, charset: false, quietDeps: true, silenceDeprecations: ['if-function'] }).css
    for (const harmony of [true, false]) {
      const native = preprocess(css, {
        APP: true, APP_HARMONY: harmony, APP_ANDROID: !harmony, VUE3_VAPOR: true, MP_WEIXIN: false, H5: false
      }, { type: 'css' })
      const rules = [...native.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      const values = selector => Object.fromEntries(rules
        .filter(([, names]) => names.trim().split(/,\s*/).includes(selector))
        .flatMap(([, , body]) => [...body.matchAll(/([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()])))
      for (const card of ['.mobile-group', '.mobile-account-card', '.mobile-card-surface', '.' + client + '-card']) {
        const style = values(card)
        assert.match(style['border-radius'], /^var\(--mobile-glass-card-radius,/, card)
        assert.match(style['background-color'], /^var\(--mobile-glass-panel-fill,/, card)
        assert.match(style['box-shadow'], /--mobile-glass-card-elevation/, card)
      }
      assert.equal(values('.mobile-operation-form')['--mobile-transport-card-gap'], '12px')
      assert.equal(values('.mobile-operation-form')['--mobile-form-row-gap'], '12px')
      assert.equal(values('.mobile-operation-form')['--mobile-stack-gap'], '12px')
      assert.equal(values('.mobile-operation-form')['--mobile-stack-gap'], values('.mobile-form-stack')['--mobile-stack-gap'])
      assert.equal(values('.mobile-form-stack')['--mobile-form-row-gap'], '0px')
      const list = values('.mobile-list-stack')
      assert.equal(list['--mobile-group-section-gap'], '12px')
      assert.equal(list['--mobile-section-heading-gap'], '12px')
      const headingRow = values('.mobile-section-heading-row')
      const section = coreSource('components/MobileSectionHeading.vue')
      assert.match(section, /'mobile-section-heading--stacked': !inline/)
      assert.match(section, /\.mobile-section-heading--stacked\s*\{\s*margin-bottom: var\(--mobile-section-heading-gap, 8px\)/)
      assert.doesNotMatch(section, /\.mobile-section-heading\s*\{[^}]*margin-bottom:/)
      assert.equal(headingRow['margin-bottom'], '12px')
      assert.equal(values('.mobile-section-heading-row--compact')['margin-bottom'], '8px')
      // Keep the 12px top inset of MobileActionGroup even as the only child.
      assert.equal(values('.' + client + '-content')['--mobile-action-group-top'], undefined)
      assert.match(coreSource('components/MobileActionGroup.vue'), /margin-top:\s*var\(--mobile-action-group-top, 12px\)/)
      for (const card of ['.glass-card', '.mobile-card-surface', '.fold-native', '.' + client + '-card']) {
        assert.match(values(card)['margin-bottom'], /^var\(--mobile-transport-card-gap,/, card)
      }
      assert.equal(values('.mobile-glass-controls')['--mobile-glass-card-radius'], '28px')
      assert.equal(values('.mobile-glass-controls')['--mobile-glass-card-stroke'], '0px')
      assert.equal(values('.mobile-card-stack')['--mobile-glass-card-stroke'], '1px')
      assert.equal(values('.' + client + '-card')['border-width'], 'var(--mobile-glass-card-stroke, 0px)')
      assert.equal(values('.section-title')['font-size'], 'var(--mobile-type-subtitle, 16px)')
      assert.equal(values('.mobile-glass-off')['--mobile-glass-panel-fill'], 'var(--mobile-workspace-surface)')
      assert.equal(values('.mobile-settings-danger-row')['box-shadow'], 'none')
      assert.equal(values('.mobile-dock--sticky')['border-top-left-radius'], '24px')
      assert.equal(values('.tms-primary-action')['--mobile-workspace-on-accent'], '#fff')
    }
  })
}

const shipper = 'modules/supabase-mobile-tms-shipper/src/'
const skip = !existsSync(new URL(shipper + 'App.vue', root)) && 'Consumer not checked out'
test('shipper scoped styles preserve panel material and the 68px two-line message target', { skip }, () => {
  for (const [path, selector] of [
    ['components/business/order/TmsOrderCard/index.vue', '.order-card'],
    ['pages/order/StaffCreate.vue', '.booking-group'],
    ['pages/message/index.vue', '.message-row']
  ]) {
    const source = read(shipper + path).match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]
    const css = compileString(source.replaceAll('@mobile-core/styles/', ''), {
      loadPaths, quietDeps: true, silenceDeprecations: ['if-function']
    }).css
    for (const harmony of [true, false]) {
      const native = preprocess(css, {
        APP: true, APP_HARMONY: harmony, APP_ANDROID: !harmony, VUE3_VAPOR: true, MP_WEIXIN: false, H5: false
      }, { type: 'css' })
      const rules = [...native.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      const body = rules.filter(([, name]) => name.trim() === selector).map(([, , rule]) => rule).join('\n')
      assert.ok(body, path)
      if (selector === '.message-row') {
        assert.match(body, /min-height:\s*48px;/)
        assert.doesNotMatch(body, /min-height:\s*68px;/)
      } else {
        assert.doesNotMatch(body, /(?:background(?:-color)?|border(?:-radius)?|box-shadow):/, path)
      }
    }
  }
})

test('shipper label-only actions retain text and tone in native exports', { skip }, () => {
  const native = page => {
    const file = shipper + 'pages/' + page + '/index.vue'
    return prepareNativeTemplate(read(file), file)
  }
  const inbox = native('message')
  assert.match(inbox, /<text class="mobile-action__label mobile-action__label--link"[^>]*>全部标为已读<\/text>/)
  assert.match(inbox, /<text class="mobile-action__label mobile-action__label--primary">进入{{ related\.title }}<\/text>/)
  assert.match(native('home'), /<text class="mobile-action__label mobile-action__label--link">重新获取运单数量<\/text>/)
})

test('native action groups count the two vertical insets once', () => {
  const style = file => coreSource('components/' + file + '.vue').match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]
  const group = compileString(style('MobileActionGroup').replace('../styles/native-layout', 'native-layout'), { loadPaths }).css
  for (const harmony of [true, false]) {
    const native = css => preprocess(css, {
      APP: true, APP_HARMONY: harmony, APP_ANDROID: !harmony, VUE3_VAPOR: true, H5: false, MP_WEIXIN: false
    }, { type: 'css' })
    assert.match(native(group), /\.detail-actions\s*\{[^}]*--mobile-list-row-height:\s*28px;/)
    assert.match(native(style('MobileAction')), /\.mobile-action--row\s*\{[^}]*min-height:\s*var\(--mobile-list-row-height,\s*48px\)/)
  }
})

test('Harmony list skeletons keep the divider inside the web row height', () => {
  const source = coreSource('components/MobileListSkeleton.vue')
  const variant = platform => {
    const flags = { H5: platform === 'web', APP: platform !== 'web', VUE3_VAPOR: platform !== 'web',
      APP_HARMONY: platform === 'harmony', APP_ANDROID: platform === 'android' }
    const part = (tag, type) => preprocess(source.split('<' + tag)[1].split('</' + tag + '>')[0], flags, { type })
    return { css: part('style', 'css').replace(/\/\*[\s\S]*?\*\//g, ''), template: part('template', 'html') }
  }
  const { css, template } = variant('harmony')
  const row = css.match(/\.mobile-list-skeleton__row\s*\{([^}]*)\}/)[1]
  assert.match(row, /min-height:calc\(var\(--mobile-touch-min,44px\) \+ var\(--mobile-space-4,16px\)\)/)
  assert.doesNotMatch(row, /(?:padding(?:-top|-bottom)?|border-bottom)\s*:/)
  assert.match(row, /position:relative/)
  assert.match(template, /v-if="index < count" class="mobile-list-skeleton__divider"/)
  assert.match(css, /__divider\s*\{[^}]*position:absolute;[^}]*background-color:var\(--mobile-workspace-line,#d1d1d6\)/)
  assert.doesNotMatch(css, /var\([^)]*,\s*var\(/)
  assert.match(css, /__row--tree\s*\{[^}]*height:64px/)
  assert.match(css, /__leading\s*\{[^}]*width:38px; height:38px;/)
  for (const other of ['android', 'web']) {
    const original = variant(other)
    assert.doesNotMatch(original.template + original.css, /__divider/)
    assert.match(original.css, /__row--last\s*\{ border-bottom:0;/)
    assert.match(original.css, /solid var\(--mobile-glass-line,/)
  }
})

test('native waybill photos zoom around the centre without enlarging the letterbox', () => {
  const stage = { width: 360, height: 624 }
  assert.deepEqual(imageZoomFrame(stage, { width: 1000, height: 720 }), {
    width: 720, height: 624, left: 180, top: 0,
  })
  assert.deepEqual(imageZoomFrame(stage, { width: 400, height: 1600 }), {
    width: 360, height: 1248, left: 0, top: 312,
  })
  assert.deepEqual(imageZoomFrame(stage, { width: 1000, height: 1000 }), {
    width: 720, height: 720, left: 180, top: 48,
  })
  assert.equal(imageZoomFrame({ width: 0, height: 624 }, stage), undefined)
})

test('Harmony photo pan starts centred and clamps both edges without moving the letterbox', () => {
  const stage = { width: 360, height: 624 }
  for (const image of [{ width: 1000, height: 720 }, { width: 400, height: 1600 }, { width: 900, height: 900 }]) {
    const frame = imageZoomFrame(stage, image)
    const track = imagePanTrack(frame)
    const position = point => [parseFloat(track.style.left) + point.x, parseFloat(track.style.top) + point.y]
    const left = stage.width - frame.width, top = stage.height - frame.height
    assert.deepEqual(position(track.origin), [left / 2, top / 2])
    const drag = beginNativeDrag({ id: 7, x: 50, y: 80 }, track.origin)
    const move = delta => position(moveNativeDrag(drag, { id: 7, x: 50 + delta, y: 80 + delta }, track.bounds, frame))
    assert.deepEqual(move(12), [Math.min(0, left / 2 + 12), Math.min(0, top / 2 + 12)])
    assert.deepEqual(move(-1000), [left, top])
    assert.deepEqual(move(1000), [0, 0])
    assert.equal(moveNativeDrag(drag, { id: 8, x: 0, y: 0 }, track.bounds, frame), undefined)
  }
})

test('Harmony uses a clipped drag surface while Android retains two-axis scrolling', () => {
  const file = 'packages/mobile-core/src/components/media/MobileImagePreview/modules/MobileNativeImageViewer.vue'
  const template = prepareNativeTemplate(read(file), file).split('<template>')[1].split('</template>')[0]
  const render = harmony => preprocess(template, { APP: true, APP_HARMONY: harmony, APP_ANDROID: !harmony, VUE3_VAPOR: true }, { type: 'html' })
  for (const target of [render(false), render(true)]) {
    assert.equal(target.match(/glass-material="tinted"/g)?.length, 4)
    assert.match(target, /mobile-native-image-viewer__footer" :style="[^"]*\bfooterStyle\b/)
  }
  assert.match(render(true), /<MobileNativeDragHandle :model-value="panTrack\.origin" :bounds="panTrack\.bounds"/)
  assert.doesNotMatch(render(true), /<scroll-view/)
  assert.match(render(false), /<scroll-view[^>]*direction="all"/)
  assert.doesNotMatch(render(false), /<MobileNativeDragHandle/)
})

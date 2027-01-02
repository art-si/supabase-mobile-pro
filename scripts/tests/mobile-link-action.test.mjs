import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { effectScope, nextTick, reactive, shallowRef, watch } from 'vue'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'

const read = name => coreSource(name)
const action = read('components/MobileAction.vue')
const template = parse(action).descriptor.template.ast
const roots = template.children.filter(node => ['button', 'view'].includes(node.tag))
const binding = (node, key) => node.props.find(item => item.name === 'bind' && item.arg?.content === key)?.exp.content
const render = (expression, props) => Function(...Object.keys(props), 'return (' + expression + ')')(...Object.values(props))
const defaults = {
  variant:'link', tone:undefined, glassMaterial:'clear', glassTint:0, glass:true, block:true,
  wrap:undefined, loading:false, ariaBusy:false, disabled:false, leadingIcon:'back', label:'返回', lens:false,
}

test('native business tools keep their hit areas without requesting a second glass surface', () => {
  for (const [name, pattern, expected] of [
    ['ToolButton', /class="mobile-tool"/, 1],
    ['Tree', /class="mobile-tree__toggle"/, 1],
    ['OrderSheet', /class="order-choice"/, 3],
    ['Evidence', /class="mobile-evidence__add-link"/, 1],
    ['UsageGuide', /class="guide-launch"/, 2],
    ['LookupHome', /class="lookup-action"/, 1]
  ]) {
    const source = read('components/Mobile' + name + '.vue')
    const native = prepareNativeTemplate(source, 'Mobile' + name + '.vue')
    const actions = [...native.matchAll(/<MobileAction\b(?:"[^"]*"|'[^']*'|[^'">])*>/g)]
      .map(match => match[0]).filter(tag => pattern.test(tag))
    assert.equal(actions.length, expected, name)
    for (const tag of actions) {
      assert.doesNotMatch(tag, /glass-material=|native-round-icon/, name)
      assert.match(tag, /variant="[^"]*(?:link|icon)/, name)
    }
  }
  assert.match(read('components/MobileToolButton.vue'), /min-width:44px;min-height:44px/)
})

test('startup keeps return links on their original event and retry as the primary action', () => {
  const html = parse(read('components/MobileStartup.vue')).descriptor.template.content
  const actions = html.slice(html.indexOf('class="mobile-startup__actions">'), html.indexOf('v-else-if="loadingAction"'))
  const link = actions.match(/<MobileAction v-if="([^"]+)" variant="link" @click="emit\('action'\)"/)
  assert.ok(link)
  assert.ok(render(link[1], { action:'返回工作台', actionAsLink:true }))
  assert.ok(!render(link[1], { action:'重试', actionAsLink:false }))
  assert.ok(!render(link[1], { action:'', actionAsLink:true }))
  assert.match(actions, /<MobileAction v-else-if="action" tone="primary" block @click="emit\('action'\)"/)
  assert.match(actions, /<view v-else-if="action" class="mobile-startup__native-action"/)
  assert.match(actions, /<MobileAction v-if="secondaryAction" variant="link" @click="emit\('secondary'\)"/)
  assert.match(html, /v-else-if="loadingAction"[^>]*variant="link" @click="emit\('secondary'\)"/)
})

test('only a live native startup with a cancel action consumes system Back', () => {
  const script = parse(read('components/MobileStartup.vue')).descriptor.scriptSetup.content
  assert.doesNotMatch(glassScript(script, 'H5'), /onBackPress/)
  for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
    const source = glassScript(script, platform)
    const handler = source.slice(source.indexOf('let mounted = true'))
    const props = { loadingAction: '', error: '' }
    let back, unmount
    const events = []
    Function('props', 'onBackPress', 'onBeforeUnmount', 'emit', handler)(
      props, listener => { back = listener }, release => { unmount = release }, name => events.push(name))
    assert.equal(back(), false)
    props.loadingAction = '返回工作台'
    assert.equal(back({ from: 'navigateBack' }), false)
    assert.equal(back({ from: 'backbutton' }), true)
    props.error = '暂时无法连接'
    assert.equal(back(), false)
    props.error = ''
    unmount()
    assert.equal(back(), false)
    assert.deepEqual(events, ['secondary'])
  }
})

test('the inline evidence target keeps the same 48px height in the native action styles', () => {
  const evidence = read('components/MobileEvidence.vue')
  const styles = read('styles/actions.scss')
  assert.match(evidence, /^\.mobile-evidence__add-link\s*\{[^}]*--mobile-action-link-height:\s*48px;/m)
  const rules = [...styles.matchAll(/\.mobile-action--link\s*\{([^}]+)}/g)]
  assert.match(rules.at(-1)[1], /min-height: var\(--mobile-action-link-height, 44px\)/)
})

test('upload links respect the workspace, upload limit, busy state and explicit solid control', () => {
  const evidence = read('components/MobileEvidence.vue')
  const workspace = read('components/MobileWorkspace.vue')
  for (const platform of ['APP_HARMONY', 'APP_ANDROID', 'H5']) {
    const script = glassScript(parse(workspace).descriptor.scriptSetup.content, platform)
    assert.match(script, /provide\('mobile-inline-actions', !props.brandDisplay\)/, platform)
  }
  const definition = name => evidence.match(new RegExp('const ' + name + ' = computed\\(\\(\\) => (.*)\\)'))[1]
  const props = { limit: 1, images: [] }
  const show = () => render(definition('showUpload'), { props })
  const link = inlineActions => render(definition('inlineUpload'), { props, inlineActions })
  assert.equal(show(), true)
  assert.equal(link(true), true)
  assert.equal(link(false), false)
  props.addButtonVariant = 'solid'
  assert.equal(link(true), false)
  for (const key of ['readonly','hideAddButton']) {
    props[key] = true
    assert.equal(show(), false)
    props[key] = false
  }
  props.images.push('one.jpg')
  assert.equal(show(), false)
  assert.match(evidence, /class="mobile-evidence__add-link"[^]*?:disabled="uploadUnavailable" :aria-busy="uploading"\s+@click="upload"/)
})

test('link wins over stale material inputs on a reused action, even when disabled or full width', () => {
  assert.equal(roots.length, 2)
  for (const root of roots) {
    const classes = binding(root, 'class')
    for (const glassMaterial of ['clear','tinted',undefined]) {
      for (const tone of [undefined,'danger','primary']) {
        for (const disabled of [true,false]) {
          const props = { ...defaults, glassMaterial, tone, disabled }
          const state = render(classes, props)
          assert.equal(state['mobile-action--link'], true)
          assert.equal(state['mobile-action--danger'], tone === 'danger')
          assert.equal(state['mobile-action--disabled'], disabled)
          for (const name of ['primary','capsule','clear','lens','frost']) {
            assert.ok(!state['mobile-action--' + name], name)
          }
          if (root.tag === 'button') {
            assert.equal(render(binding(root, 'data-material'), props), undefined)
            assert.equal(render(binding(root, 'data-tint'), props), undefined)
          }
          assert.equal(render(binding(root, 'tabindex'), props), disabled ? -1 : 0)
        }
      }
    }
    const submit = render(classes, { ...defaults, variant:'plain', glassMaterial:undefined, tone:'primary' })
    assert.ok(submit['mobile-action--primary'] && submit['mobile-action--capsule'])
    assert.ok(render(classes, { ...defaults, variant:'plain' })['mobile-action--clear'])
  }
})

test('text actions never bind a moving highlight or a frosted rim', () => {
  const enabled = [
    action.match(/const glassButton = computed\(\(\) => ([\s\S]*?)\)\r?\nconst lens/)[1],
    action.match(/const mini = useWechatGlassPress\([^,]+,\s*\(\) => ([^,]+),/)[1],
  ]
  for (const expression of enabled) {
    const accepts = props => render(expression, { props, glass:{value:true} })
    assert.equal(accepts(defaults), false)
    assert.equal(accepts({ ...defaults, tone:'primary' }), false)
    assert.equal(accepts({ ...defaults, variant:'plain' }), true)
    assert.equal(accepts({ ...defaults, variant:'icon' }), true)
  }
  assert.match(read('web-glass.ts'), /activeSelectors[^\n]+:not\([^)]*\.mobile-action--link\)/)
  const rule = action.match(/\.mobile-action\.mobile-action--link\s*\{([^}]+)\}/)[1]
  for (const declaration of ['min-width: 44px','min-height: 44px','background: transparent',
    'border: 0','border-radius: 0','box-shadow: none']) assert.ok(rule.includes(declaration), declaration)
})

test('a busy text action keeps one progress indicator without reactivating stale clear material', () => {
  const button = roots.find(node => node.tag === 'button')
  for (const loading of [false,true,false]) {
    const props = { ...defaults, loading, ariaDisabled:false }
    const state = render(binding(button, 'class'), props)
    assert.equal(state['mobile-action--busy'], loading)
    assert.equal(state['mobile-action--link'], true)
    assert.ok(!state['mobile-action--capsule'] && !state['mobile-action--clear'])
    assert.equal(render(binding(button, 'data-material'), props), undefined)
    assert.equal(render(binding(button, 'aria-disabled'), props), loading)
    assert.equal(render(binding(button, 'loading'), props), loading || undefined)
    assert.equal(render(binding(button, 'tabindex'), props), 0)
  }
  assert.match(action, /\.mobile-action--link:not\(\.mobile-action--busy\)::before/)
  assert.doesNotMatch(action, /\.mobile-action--link::before/)
  assert.match(read('components/MobileToolButton.vue'), /<MobileIcon v-if="!loading"/)
})

test('upload status uses a contrast strip behind plain text actions on every renderer', () => {
  const uploader = read('components/MobileMediaUploader.vue')
  const retry = uploader.match(/\.mobile-media-uploader__retry\.mobile-action\s*\{([^}]+)\}/)?.[1]
  assert.match(retry, /min-height:\s*44px/)
  assert.match(retry, /background-color:\s*transparent/)
  assert.match(retry, /border-radius:\s*0;/)
  assert.doesNotMatch(retry, /shadow|gradient/)
  assert.match(uploader, /\.mobile-media-uploader__status\s*\{[^}]*background-color:\s*var\(--mobile-workspace-surface/)
})

test('pagination hands focus to retry only if the replaced footer still owned it', async t => {
  const script = parse(read('components/MobileListFooter.vue')).descriptor.scriptSetup.content
  const body = script.slice(script.indexOf('const container ='), script.indexOf('onBeforeUnmount(stopRestoringFocus)'))
  const code = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const setup = Function('props','watch','ref','document','canRequest', code + '\nreturn container')
  for (const scenario of ['auto-load','user moved','another touch','background','scroll only','success']) {
    await t.test(scenario, async () => {
      const props = reactive({ loading:false, error:'' })
      const more = {}, outside = {}, body = {}
      const doc = Object.assign(new EventTarget(), {
        activeElement:scenario === 'scroll only' ? outside : more,
        body, hasFocus:() => scenario !== 'background',
      })
      let scrolled = false
      const retry = {
        focus() { doc.activeElement = retry },
        scrollIntoView() { scrolled = true },
      }
      const scope = effectScope()
      try {
        scope.run(() => {
          const container = setup(props, watch, shallowRef, doc, () => false)
          container.value = {
            contains:node => node === more,
            querySelector:s => s === '.mobile-load-error__retry' ? retry : null,
          }
        })
        // An observer may initiate the request without any keyup.
        props.loading = true
        await nextTick()
        if (doc.activeElement === more) doc.activeElement = body
        if (scenario === 'user moved') {
          doc.activeElement = outside
          doc.dispatchEvent(new Event('focusin'))
          doc.activeElement = body
        }
        if (scenario === 'another touch') doc.dispatchEvent(new Event('pointerdown'))
        if (scenario !== 'success') props.error = '分页失败'
        props.loading = false
        await nextTick()
        assert.equal(doc.activeElement === retry, scenario === 'auto-load')
        assert.equal(scrolled, scenario === 'auto-load')
      } finally {
        scope.stop()
      }
    })
  }
})

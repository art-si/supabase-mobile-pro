import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import * as vue from 'vue'
import ts from 'typescript'
import { prepareDockShader, prepareNativeTemplate, prepareTabBarMotion } from '../mobile-x-project.mjs'

const src = name => coreSource(name + '.ts')
function moduleOf(source, deps = {}, globals = {}) {
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } })
  const api = {}
  const get = name => {
    if (!(name in deps)) throw Error('Unexpected dependency ' + name)
    return deps[name]
  }
  Function('exports', 'require', ...Object.keys(globals), outputText)(api, get, ...Object.values(globals))
  return api
}
const base = 'vendor/liquid-glass/'
const model = src(base + 'glass-tab-bar-motion')
const engine = src(base + 'engine')
const { dockProjection, paintDockFace } = moduleOf(src('native-dock-face'))

test('native optical layers are siblings of the rounded material and never inherit its clip', () => {
  const filename = 'MobileBottomNav.vue'
  const source = coreSource('components/' + filename)
  const staged = prepareNativeTemplate(source, filename)
  function hostFor(target) {
    const active = [true]
    const platform = staged.split('\n').filter(line => {
      const directive = line.match(/^\s*<!-- #(ifdef|ifndef|endif)\s*(.*?)\s*-->/)
      if (!directive) return active.at(-1)
      const [, op, name] = directive
      if (op === 'endif') active.pop()
      else active.push(active.at(-1) && (name === 'APP && VUE3-VAPOR' || name === target) === (op === 'ifdef'))
      return false
    }).join('\n')
    const { descriptor, errors } = parse(platform, { filename })
    assert.deepEqual(errors, [])
    return find(descriptor.template.ast, 'bottom-nav__plate')
  }
  const element = (node, name) => node.children?.find(child =>
    child.props?.some(prop => prop.name === 'class' && prop.value?.content.split(' ').includes(name)))
  function find(node, name) {
    if (element(node, name)) return node
    for (const child of node.children ?? []) {
      const owner = find(child, name)
      if (owner) return owner
    }
  }
  const host = hostFor('APP-ANDROID')
  for (const [bar, row] of [[host, 'bottom-nav__ink'], [hostFor('APP-HARMONY'), 'bottom-nav__art-row']]) {
    const resting = bar.children.find(child => child.props?.some(prop =>
      prop.arg?.content === 'style' && /\brestingStyle\b/.test(prop.exp?.content)))
    assert.ok(resting, 'missing resting indicator in ' + row)
    assert.ok(element(bar, 'bottom-nav__indicator--travel'))
    assert.ok(element(bar, row))
    assert.ok(bar.children.indexOf(resting) > bar.children.indexOf(element(bar, 'bottom-nav__plate')))
    assert.ok(bar.children.indexOf(resting) < bar.children.indexOf(element(bar, row)), 'keep resting selection behind branded icons and labels')
    if (row === 'bottom-nav__art-row') assert.ok(bar.children.indexOf(resting) < bar.children.indexOf(element(bar, 'bottom-nav__face')))
    assert.ok(bar.children.indexOf(element(bar, 'bottom-nav__indicator--travel')) < bar.children.indexOf(element(bar, row)))
  }
  assert.ok(element(host, 'bottom-nav__ink'))
  assert.ok(element(hostFor('APP-HARMONY'), 'bottom-nav__face'))
  assert.equal(element(host, 'bottom-nav__underlay'), undefined)
  const shadow = element(host, 'bottom-nav__shadow')
  assert.equal(shadow.tag, 'view')
  assert.equal(shadow.props.find(prop => prop.arg?.content === 'flatten').exp.content, 'false')
  assert.ok(host.children.indexOf(shadow) > host.children.indexOf(element(host, 'bottom-nav__plate')))
  for (const name of ['bottom-nav__indicator', 'bottom-nav__indicator--travel', 'bottom-nav__ink'])
    assert.ok(host.children.indexOf(shadow) < host.children.indexOf(element(host, name)))
  assert.match(source, /\.bottom-nav__shadow\s*\{[^}]*pointer-events:\s*none/)
  assert.equal(element(hostFor('APP-HARMONY'), 'bottom-nav__shadow'), undefined)
  assert.match(host.props.find(prop => prop.arg?.content === 'style').exp.content, /\bbarStyle\b/)
  assert.ok(element(hostFor('APP-HARMONY'), 'bottom-nav__underlay'))
  assert.ok(element(host, 'bottom-nav__indicator--travel').isSelfClosing)
  assert.match(host.props.find(prop => prop.arg?.content === 'class').exp.content, /floating && !layered/)
  const ink = element(host, 'bottom-nav__ink')
  const feedback = element(ink, 'bottom-nav__item').props.find(prop => prop.arg?.content === 'native-hover-class')
  const select = Function('canLift', 'item', 'return ' + feedback.exp.content)
  // Stop at the actual view. An undeclared hover-class on a component
  // loses to the default press class that the component binds itself.
  const action = coreSource('components/MobileAction.vue')
  assert.match(action, /nativeHoverClass\?: string/)
  const binding = action.match(/<view\s+class="mobile-action"[\s\S]*?:hover-class="([^"]+)"/)
  const actual = Function('nativeHoverClass', 'loading', 'disabled', 'lens', 'ariaDisabled', 'ariaBusy', 'return ' + binding[1])
  const hover = (lift, item) => actual(select(lift, item), false, false, false)
  assert.equal(actual(undefined, false, false, false), 'mobile-action--pressed')
  assert.equal(actual('custom', false, true, false), 'none')
  assert.equal(actual('custom', false, false, false, true, false), 'none')
  assert.equal(actual('custom', false, false, false, false, true), 'none')
  assert.equal(hover(true, {}), 'none')
  assert.equal(hover(true, { action:true }), 'bottom-nav__item--pressed')
  assert.equal(hover(false, {}), 'bottom-nav__item--pressed')
})

test('Android excludes the whole dock from blur capture, suspends for stacked sheets and lets the lifted lens overflow', () => {
  const source = coreSource('components/MobileBottomNav.vue')
  function branch(platform) {
    const active = [true]
    return source.split('\n').filter(line => {
      const directive = line.match(/^\s*(?:\/\/|\/\*)\s*#(ifdef|ifndef|endif)\s*(.*?)(?:\s*\*\/)?\s*$/)
      if (!directive) return active.at(-1)
      const [, op, name] = directive
      if (op === 'endif') active.pop()
      else {
        const enabled = name.split(/\s*&&\s*/).every(flag => ['APP', 'VUE3-VAPOR', platform].includes(flag))
        active.push(active.at(-1) && enabled === (op === 'ifdef'))
      }
      return false
    }).join('\n')
  }
  const covers = vue.ref(0)
  const display = vue.reactive({ settings: { glass: '标准' } })
  const dock = { railTransform: vue.ref('scaleX(1)'), face: vue.ref(null), reduced: vue.ref(false) }
  const index = vue.ref(0)
  const props = {
    nativeWorkbenchRailHeight: moduleOf(src('native-style-tokens')).nativeWorkbenchRailHeight,
    computed: vue.computed, covers, display, dock, layered: vue.ref(true), railHeight: vue.ref(62),
    railWidth: vue.ref(387), palette: vue.ref({ muted: '#333', fill: '#ffffff' }), moving: vue.ref(true), fluid: 'travel',
    nativeInsets: vue.ref({}), shadowFallback: vue.ref(false),
    floating: vue.ref(true), glassStyle: vue.ref({})
  }
  function styles(platform, measure = false) {
    const s = branch(platform)
    const css = s.match(/\.bottom-nav__bar--layered\s*\{([^}]+)\}/)[1]
    const script = parse(s).descriptor.scriptSetup.content
    const ast = ts.createSourceFile('dock.ts', script, ts.ScriptTarget.ES2022)
    const names = ['underlayStyle', 'barStyle', 'inkFrame', 'castShadow', 'plateStyle', 'glassAlpha', 'railKey',
      'workbenchRail', 'fixedWorkbench', 'fixedSelection']
    if (measure) names.push('wideWorkbenchRail','workbenchPadding','navPadding','railOffset','railWidth','railHeight','layered','floating','moving')
    const code = ast.statements.filter(node => ts.isFunctionDeclaration(node) && node.name?.text === 'projectedInk' ||
      ts.isVariableStatement(node) && names.includes(node.declarationList.declarations[0].name.getText(ast)))
      .map(node => 'export ' + node.getText(ast)).join('\n')
    const environment = Object.fromEntries(Object.entries(props).filter(([key]) => !names.includes(key)))
    const options = vue.reactive({ liquid: true, items: [{}, { iconOnly: true }, {}] })
    const viewportWidth = vue.ref(361), optical = vue.ref(true), dockDark = vue.ref(false)
    return { css, options, viewportWidth, optical, dockDark, ...moduleOf(code, {}, {
      ...environment, index, materialFrame: vue.ref({}), shader: vue.ref(true), spectral: vue.ref(false),
      props: options, viewportWidth, optical, dockDark,
      dockProjection: (_lens, _x, y) => ({ sampleY: y })
    }) }
  }
  const android = styles('APP-ANDROID'), harmony = styles('APP-HARMONY')
  // Replay the fixed → floating change made from the appearance subpage.
  const floatingKey = harmony.railKey.value
  props.floating.value = false
  props.layered.value = false
  assert.notEqual(harmony.railKey.value, floatingKey)
  assert.equal(harmony.barStyle.value.width, '100%')
  assert.equal(harmony.fixedWorkbench.value, false)
  assert.equal(android.fixedWorkbench.value, false)
  props.railWidth.value = 356
  props.floating.value = true
  props.layered.value = true
  assert.equal(harmony.railKey.value, floatingKey)
  assert.equal(harmony.barStyle.value.width, '356px')
  assert.match(branch('APP-HARMONY'), /:key="railKey" :id="dock\.barId"/)
  assert.match(branch('APP-HARMONY'), /\.bottom-nav__art-row\s*\{[^}]*width:\s*100%/)
  props.railWidth.value = 387
  assert.match(android.css, /border-radius:\s*spacing\.\$pill/)
  assert.match(android.css, /overflow:\s*visible/)
  assert.doesNotMatch(harmony.css, /border-radius/)
  assert.equal(harmony.barStyle.value.backdropFilter, undefined)
  assert.equal(harmony.underlayStyle.value.backdropFilter, 'blur(14px)')
  assert.equal(android.barStyle.value.backdropFilter, 'blur(14px)')
  // Android rounds the native em to a whole pixel. An integral em at 2x
  // must not receive the extra two physical pixels used by the fallback.
  assert.equal(android.projectedInk(0, false), undefined)
  assert.equal(android.projectedInk(0, true).top, '-2px')
  assert.equal(harmony.projectedInk(0, false).top, undefined)
  assert.equal(harmony.projectedInk(0, true).top, '-3px')
  props.nativeInsets.value['--mobile-type-nav'] = '15px'
  assert.equal(android.projectedInk(1, true).top, '-2.5px')
  props.nativeInsets.value['--mobile-type-nav'] = '11px'
  assert.equal(harmony.projectedInk(1, true).top, '-2.75px')
  props.nativeInsets.value['--mobile-type-nav-advance'] = '0'
  assert.equal(android.projectedInk(0, true).top, harmony.projectedInk(0, true).top)
  // 11px at 3.25x on the Android handset has a .75px fractional advance.
  props.nativeInsets.value['--mobile-type-nav-advance'] = '0.75'
  assert.equal(android.projectedInk(0, true).top, '-2.0625px')
  props.nativeInsets.value['--mobile-type-nav-advance'] = '0.875'
  assert.equal(android.projectedInk(0, true).top, -11 / 4 + 11 / 12 * .875 + 'px')
  delete props.nativeInsets.value['--mobile-type-nav-advance']
  props.moving.value = false
  assert.equal(android.projectedInk(1, true), undefined)
  assert.equal(harmony.projectedInk(1, true).top, '0px')
  props.moving.value = true
  delete props.nativeInsets.value['--mobile-type-nav']
  // The centre action is icon-only. Both labelled columns must stay at the
  // same height on activation, while the Harmony lens samples the shifted ink.
  dock.face.value = { x: 8, h: 54 }
  for (const os of ['APP-ANDROID', 'APP-HARMONY']) {
    assert.match(branch(os), /'bottom-nav--workbench': workbenchRail,/)
    assert.match(branch(os), /\.bottom-nav--workbench\s*\{\s*padding-bottom: calc\(8px \+ var\(--mobile-safe-bottom, 0px\)\);/)
    assert.match(branch(os), /'bottom-nav__content--workbench-action': workbenchRail && moving && fluid === 'travel' && item\.iconOnly/)
    assert.match(branch(os), /\.bottom-nav__content--workbench-action\s*\{\s*padding-top: 1px;/)
    assert.match(branch(os), /\.bottom-nav__content--liquid\s*\{\s*padding: 1px 0 2px;/)
    assert.match(branch(os), /\.bottom-nav__content--only\s*\{\s*padding: 0;/)
  }
  for (const material of [{}, { '--mobile-workbench-rail': '1' }]) {
    props.nativeInsets.value = material
    assert.equal(harmony.workbenchRail.value, false)
    assert.equal(android.workbenchRail.value, false)
    assert.equal(harmony.projectedInk(0, false).sampleY, -12 * .56 - 1)
    assert.equal(harmony.projectedInk(0, true).sampleY, 11)
    assert.equal(harmony.projectedInk(2, true).sampleY, 11)
    assert.equal(harmony.projectedInk(1, false).sampleY, 0)
  }
  const workspace = coreSource('components/MobileWorkspace.vue')
  assert.match(workspace, /if \(!props\.brandDisplay && \(workspaceAppearance \|\| props\.workbenchPreset\)\) \{\s*styles\['--mobile-workbench-nav-label'\] = '1'/)
  props.nativeInsets.value = { '--mobile-workbench-nav-label': '1' }
  assert.equal(android.workbenchRail.value, true)
  assert.equal(harmony.workbenchRail.value, true)
  assert.equal(harmony.projectedInk(0, false).sampleY, -12 * .56 - 1)
  assert.equal(harmony.projectedInk(0, true).sampleY, 11)
  assert.equal(harmony.projectedInk(2, true).sampleY, 11)
  assert.equal(harmony.projectedInk(1, false).sampleY, .5)
  props.floating.value = false
  assert.equal(harmony.projectedInk(0, false).sampleY, -12 * .56)
  assert.equal(harmony.projectedInk(1, false).sampleY, 0)
  assert.equal(harmony.workbenchRail.value, false)
  assert.equal(android.workbenchRail.value, false)
  // Fixed H5 workbench: 288x60 border box, 1px border and 4px inset per side.
  // The static row uses no lens, travel offset or extra 3px label margin.
  display.settings.dock = '固定'
  for (const os of ['APP-ANDROID', 'APP-HARMONY']) {
    const native = branch(os)
    assert.match(native, /'bottom-nav__content--workbench-fixed': fixedWorkbench && !item\.iconOnly/)
    assert.match(native, /\.bottom-nav__content--workbench-fixed\s*\{\s*justify-content: center; padding: 0 0 2px;/)
    assert.match(native, /\.bottom-nav__label--fixed\s*\{\s*margin-top: 0;/)
    assert.match(native, /\.bottom-nav__bar--workbench-fixed\s*\{[^}]*padding: spacing\.\$control-inset;/)
  }
  for (const os of ['APP-ANDROID', 'APP-HARMONY']) {
    const platform = styles(os, true)
    assert.equal(platform.fixedWorkbench.value, true)
    assert.equal(platform.moving.value, false)
    assert.equal(platform.layered.value, true)
    assert.equal(platform.barStyle.value.height, '60px')
    assert.equal(platform.barStyle.value.width, '288px')
    const chip = () => platform.fixedSelection.value
    assert.equal(parseFloat(chip().width), 278 / 3)
    assert.equal(chip().height, '50px')
    assert.equal(chip().boxSizing, 'border-box')
    assert.equal(chip().borderStyle, 'solid')
    assert.equal(parseFloat(chip().height) - 2 * parseFloat(chip().borderWidth), 48)
    assert.equal(chip().borderColor, 'rgba(255,255,255,.96)')
    platform.dockDark.value = true
    assert.equal(chip().borderColor, 'rgba(255,255,255,.30)')
    platform.dockDark.value = false
    assert.equal(chip().transform, 'translateX(0px)')
    assert.equal(chip().transitionDuration, '220ms')
    index.value = 2
    assert.equal(chip().transform, 'translateX(' + 2 * (278 / 3) + 'px)')
    dock.reduced.value = true
    assert.equal(chip().transitionDuration, '0ms')
    dock.reduced.value = false
    index.value = -1
    assert.equal(chip(), undefined)
    index.value = 0
    for (const count of [2, 5]) {
      platform.options.items = Array.from({ length: count }, () => ({}))
      assert.equal(parseFloat(chip().width), 278 / count)
    }
    platform.viewportWidth.value = 300
    props.nativeInsets.value['--mobile-safe-right'] = '24px'
    props.nativeInsets.value['--mobile-type-nav'] = '22px'
    assert.deepEqual(platform.workbenchPadding.value, { paddingLeft: '8px', paddingRight: '24px' })
    assert.match(branch(os), /<view class="bottom-nav"[^>]*:style="navPadding"/)
    props.nativeInsets.value['--mobile-safe-bottom'] = '24px'
    const sides = platform.workbenchPadding.value
    assert.deepEqual(platform.navPadding.value, os === 'APP-ANDROID' ? { ...sides, paddingBottom: '32px' } : sides)
    assert.equal(platform.barStyle.value.width, '268px')
    assert.equal(chip().height, '52px')
    display.settings.dock = '悬浮'
    assert.equal(platform.railOffset.value, -8)
    assert.deepEqual(platform.navPadding.value, os === 'APP-ANDROID' ? { ...sides, paddingBottom: '32px' } : sides)
    assert.equal(platform.barStyle.value.width, '268px')
    props.nativeInsets.value['--mobile-safe-left'] = '24px'
    delete props.nativeInsets.value['--mobile-safe-right']
    assert.equal(platform.railOffset.value, 8)
    assert.equal(platform.barStyle.value.width, '268px')
    delete props.nativeInsets.value['--mobile-safe-left']
    assert.equal(platform.railOffset.value, 0)
    display.settings.dock = '固定'
    delete props.nativeInsets.value['--mobile-type-nav']
    platform.viewportWidth.value = 394
    platform.optical.value = false
    assert.equal(chip(), undefined)
    assert.equal(platform.barStyle.value.width, '288px')
    assert.equal(platform.barStyle.value.backgroundColor, '#ffffff')
    platform.options.liquid = false
    assert.equal(platform.fixedWorkbench.value, false)
    assert.equal(platform.workbenchPadding.value, undefined)
    assert.deepEqual(platform.navPadding.value, os === 'APP-ANDROID' ? { paddingBottom: '28px' } : undefined)
    platform.options.liquid = true
    display.settings.dock = '悬浮'
    assert.equal(platform.fixedWorkbench.value, false)
    assert.equal(platform.moving.value, true)
    assert.equal(platform.railHeight.value, 62)
    delete props.nativeInsets.value['--mobile-workbench-nav-label']
    assert.deepEqual(platform.navPadding.value, os === 'APP-ANDROID' ? { paddingBottom: '30px' } : undefined)
    props.nativeInsets.value['--mobile-safe-bottom'] = '0px'
    assert.deepEqual(platform.navPadding.value, os === 'APP-ANDROID' ? { paddingBottom: '6px' } : undefined)
    delete props.nativeInsets.value['--mobile-safe-bottom']
    props.nativeInsets.value['--mobile-workbench-nav-label'] = '1'
    display.settings.dock = '固定'
  }
  display.settings.dock = '悬浮'
  // Both transport clients use transport.scss geometry with workbench labels.
  for (const os of ['APP-ANDROID', 'APP-HARMONY']) {
    const platform = styles(os, true)
    const previous = props.nativeInsets.value
    props.nativeInsets.value = { ...previous, '--mobile-rail-max-width': '480px', '--mobile-rail-inset': '12px' }
    const vars = props.nativeInsets.value
    assert.equal(platform.barStyle.value.width, '288px')
    const { nativeOperationMetrics } = moduleOf(src('native-style-tokens'))
    const originalWidth = platform.viewportWidth.value
    for (const account of [true, false]) {
      props.nativeInsets.value = { ...vars, ...nativeOperationMetrics(vars, account) }
      platform.viewportWidth.value = 393
      assert.equal(platform.barStyle.value.width, '369px')
      assert.deepEqual(platform.workbenchPadding.value, { paddingLeft: '12px', paddingRight: '12px' })
      display.settings.dock = '固定'
      assert.equal(platform.barStyle.value.width, '288px')
      display.settings.dock = '悬浮'
    }
    props.nativeInsets.value = vars
    platform.viewportWidth.value = originalWidth
    platform.options.wideRail = true
    assert.equal(platform.barStyle.value.width, '337px')
    assert.equal(platform.barStyle.value.height, '62px')
    assert.equal(platform.railOffset.value, 0)
    vars['--mobile-type-input'] = '20px'
    assert.equal(platform.barStyle.value.height, '70px')
    platform.viewportWidth.value = 320
    vars['--mobile-safe-left'] = '24px'
    assert.equal(platform.barStyle.value.width, '284px')
    assert.equal(platform.railOffset.value, 6)
    delete vars['--mobile-safe-left']
    vars['--mobile-safe-right'] = '24px'
    assert.equal(platform.barStyle.value.width, '284px')
    assert.equal(platform.railOffset.value, -6)
    delete vars['--mobile-safe-right']
    platform.viewportWidth.value = 852
    assert.equal(platform.barStyle.value.width, '480px')
    vars['--mobile-rail-max-width'] = '418px'
    assert.equal(platform.barStyle.value.width, '418px')
    platform.viewportWidth.value = 361
    vars['--mobile-rail-inset'] = '16px'
    assert.equal(platform.barStyle.value.width, '329px')
    display.settings.dock = '固定'
    assert.equal(platform.barStyle.value.width, '288px')
    assert.deepEqual(platform.workbenchPadding.value, { paddingLeft: '8px', paddingRight: '8px' })
    assert.equal(platform.moving.value, false)
    display.settings.dock = '悬浮'
    props.nativeInsets.value = previous
  }
  props.floating.value = true
  assert.equal(harmony.fixedSelection.value, undefined)
  assert.equal(android.fixedSelection.value, undefined)
  dock.face.value = null
  assert.equal(android.castShadow.value, true)
  assert.equal(android.plateStyle.value.boxShadow, 'none')
  props.shadowFallback.value = true
  assert.equal(android.plateStyle.value.boxShadow, '0 4px 18px rgba(12,42,35,.12)')
  props.shadowFallback.value = false
  assert.equal(android.plateStyle.value.backgroundColor, '#ffffffb3')
  assert.equal(harmony.plateStyle.value.boxShadow, undefined)
  props.nativeInsets.value['--mobile-glass-shadow'] = 'none'
  assert.equal(android.castShadow.value, false)
  props.nativeInsets.value['--mobile-glass-shadow'] = '0 6px 12px #10101040'
  assert.equal(android.plateStyle.value.boxShadow, '0 6px 12px #10101040')
  assert.equal(android.castShadow.value, false)
  delete props.nativeInsets.value['--mobile-glass-shadow']
  covers.value = 2
  assert.equal(android.barStyle.value.backdropFilter, 'none')
  display.settings.glass = '极致'
  covers.value = 1
  assert.equal(android.barStyle.value.backdropFilter, 'none')
  covers.value = 0
  assert.equal(android.barStyle.value.backdropFilter, 'blur(22px)')
  assert.equal(android.plateStyle.value.backgroundColor, '#ffffff99')
  dock.railTransform.value = 'scaleX(1.04)'
  assert.equal(android.barStyle.value.transform, 'scaleX(1.04)')
  const frame = android.inkFrame.value
  // 1px bar border, 8px row inset, 4px pill overhang, 16px lift.
  const w = props.railWidth.value, h = props.railHeight.value, cell = (w - 16) / 4
  const rx = (cell + 8 + 16) / 2, ry = (h - 8 + 16) / 2
  const left = parseFloat(frame.left) + 1, top = parseFloat(frame.top) + 1
  for (const cx of [8 + cell / 2, w - 8 - cell / 2]) {
    assert.ok(cx - rx < 0 || cx + rx > w)
    assert.ok(cx - rx >= left && cx + rx <= left + parseFloat(frame.width))
    assert.ok(h / 2 - ry < 0 && h / 2 + ry > h)
    assert.ok(h / 2 - ry >= top && h / 2 + ry <= top + parseFloat(frame.height))
  }
  props.layered.value = false
  assert.equal(android.barStyle.value.backdropFilter, undefined)
  assert.equal(android.castShadow.value, false)
})

test('Android attaches one ordinary shadow view, handles late mounts, old hosts and page transitions', async () => {
  const updates = [], timers = new Set(), ticks = []
  let mount, unmount, show, hide, status = -1
  const { useDockShadow } = moduleOf(src('native-dock-shadow'), {
    vue: { ...vue, onMounted: cb => { mount = cb }, onBeforeUnmount: cb => { unmount = cb },
      nextTick: cb => ticks.push(cb) },
    '@dcloudio/uni-app': { onPageShow: cb => { show = cb }, onPageHide: cb => { hide = cb } },
    './glass-bridge': { updateGlassDockShadow(...args) {
      updates.push(args)
      if (status == null) throw Error('older plugin')
      return status
    } }
  }, { setTimeout: cb => { timers.add(cb); return cb }, clearTimeout: cb => timers.delete(cb) })
  const active = vue.ref(true), dark = vue.ref(false), w = vue.ref(387), h = vue.ref(62)
  const { style, fallback } = useDockShadow('shadow', 'rail', active, dark, w, h)
  assert.deepEqual(style.value, { width: '449px', height: '124px', top: '-32px', left: '-32px' })
  mount()
  hide()
  ticks.shift()()
  assert.equal(updates.length, 0)
  show()
  ticks.shift()()
  assert.deepEqual(updates, [['shadow', 'rail', true, false]])
  const [retry] = timers
  hide()
  assert.equal(timers.size, 0)
  retry()
  assert.equal(updates.length, 1)
  show()
  status = 1
  ticks.shift()()
  assert.equal(fallback.value, false)
  w.value = 342
  h.value = 66
  assert.equal(style.value.width, '404px')
  assert.equal(style.value.height, '128px')
  assert.equal(updates.length, 2)
  dark.value = true
  await vue.nextTick()
  ticks.shift()()
  assert.deepEqual(updates.at(-1), ['shadow', 'rail', true, true])
  active.value = false
  await vue.nextTick()
  assert.deepEqual(updates.at(-1), ['shadow', 'rail', false, true])
  active.value = true
  await vue.nextTick()
  status = null
  ticks.shift()()
  assert.equal(fallback.value, true)
  hide()
  show()
  status = 1
  ticks.shift()()
  assert.equal(fallback.value, false)
  unmount()
  assert.deepEqual(updates.at(-1), ['shadow', 'rail', false, true])
  assert.equal(timers.size, 0)
})

test('Android outer shadow clears the measured rail before publishing to its padded overlay', t => {
  const java = readFileSync(new URL('../../packages/mobile-core/uni_modules/mobile-pro-glass/utssdk/app-android/GlassDockShadow.java', import.meta.url), 'utf8')
  assert.doesNotMatch(java, /set(?:Background|Foreground|RenderEffect)\(/)
  assert.match(java, /canvas\.translate\(0f, 4f \* grid.density\)[^]+canvas\.restore\(\)[^]+PorterDuff\.Mode\.CLEAR[^]+canvas\.drawRoundRect\(box/)
  assert.match(java, /box\.inset\(rim\.inset, rim\.inset\)[^]+canvas\.clipPath\(outside\)[^]+Path\.FillType\.EVEN_ODD/)
  assert.match(java, /-rim\.inset\)[^]+paint\.setColor\(rim\.shade\)[^]+blur\(paint, 2f,[^]+2f \* rim\.inset\)[^]+paint\.setColor\(rim\.light\)[^]+blur\(paint, 1f,/)
  assert.match(java, /mounted\.get\(host\) != this[^]+host\.getOverlay\(\)\.add/)
  assert.match(java, /onViewDetachedFromWindow\(View host\) \{ remove\(host\)/)
  const grid = java.slice(java.indexOf('static final class Grid'), java.indexOf('private void refresh'))
  const rim = java.slice(java.indexOf('static final class Rim'), java.indexOf('private static void blur'))
  const dir = mkdtempSync(join(tmpdir(), 'shadow-grid-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'Check.java')
  writeFileSync(file, `class Check {
    ${grid}
    ${rim}
    public static void main(String[] args) {
      Grid physical = new Grid(1180,326,-82,-81,1017,163,2.625f);
      if (!physical.valid() || physical.left != 82 || physical.right != 1099 ||
          physical.top != 81 || physical.bottom != 244) throw new AssertionError("physical border box");
      Grid wrapped = new Grid(1180,326,0,0,1017,163,2.625f);
      if (!wrapped.valid() || wrapped.left != 81 || wrapped.top != 81 || wrapped.same(physical))
        throw new AssertionError("wrapped border box");
      if (!physical.same(new Grid(1180,326,-82,-81,1017,163,2.625f)) ||
          new Grid(0,0,0,0,1017,163,2.625f).valid() ||
          new Grid(1017,163,0,0,1017,163,2.625f).valid() ||
          new Grid(4500,800,0,0,4100,400,4f).valid()) throw new AssertionError("bounds");
      Rim light = new Rim(physical.density, false), dark = new Rim(3.5f, true);
      if (light.shade != 0x1a16173a || light.light != 0xb0ffffff || light.inset != 2.625f ||
          dark.shade != 0x55000000 || dark.light != 0x24ffffff || dark.inset != 3.5f)
        throw new AssertionError("light and dark CSS rim");
      if (Rim.blurRadius(1f, 1f) != 0f) throw new AssertionError("one pixel edge");
      for (float d : new float[]{1f, 2.625f, 3.5f}) for (float css : new float[]{1f, 2f, 18f}) {
        double sigma = Rim.blurRadius(css, d) / Math.sqrt(3) + .5;
        if (Math.abs(sigma - css * d / 2) > 1e-5) throw new AssertionError("CSS blur conversion");
      }
    }
  }`)
  const result = spawnSync('java', ['-Xmx96m', file], { windowsHide: true, encoding: 'utf8' })
  if (result.error?.code === 'ENOENT') return t.skip('The Android JDK is unavailable')
  assert.equal(result.status, 0, result.error?.message || result.stderr)
})

test('Harmony samples live icon and text positions separately and keeps distant items still', () => {
  const face = { x:54, w:112, h:70, up:1, size:1, zoom:1.16 }
  const project = (x, y) => dockProjection(face, x, y, 16).transform
  assert.match(project(0, -6), /translateY\(-0\.960px\) scale\(1\.16000\)/)
  assert.match(project(0, 15), /translateY\(2\.400px\) scale\(1\.16000\)/)
  assert.notEqual(project(48, -6), project(48, 15))
  assert.equal(project(90, 15), 'scale(1)')
  face.up = 0
  assert.equal(project(0, 15), 'scale(1)')
})

test('Harmony paints the lens at the shared optical centre, handling dark, large and narrow bars', () => {
  for (const dark of [false, true]) for (const ratio of [1, 2.625, 3.5]) for (const h of [62, 88]) {
    const face = { x:42, w:71, h:h + 8, up:1, size:1, zoom:1.16 }
    const colors = dark ? {page:0x0d0d0d, track:0x151515} : {page:0xeff1f5, track:0xfafbfc}
    const stops = [], calls = [], rim = [], contours = [], fills = []
    let arcs = 0
    const numbers = (...values) => assert.ok(values.every(Number.isFinite))
    const gradient = (...args) => {
      numbers(...args)
      return { addColorStop(at, color) {
        assert.ok(at >= 0 && at <= 1)
        if (color.startsWith('rgba(')) {
          const alpha = Number(color.slice('rgba(0,0,0,'.length, -1))
          assert.ok(alpha >= 0 && alpha <= 1)
          rim.push(alpha)
          return
        }
        assert.match(color, /^rgb\(\d+,\d+,\d+\)$/)
        stops.push(color)
      }}
    }
    const ctx = {
      canvas: { width:320*ratio, height:Math.round((h+32)*ratio) },
      save(){calls.push('save')}, restore(){calls.push('restore')}, scale:numbers,
      translate(x,y){calls.push([x,y])}, clearRect:numbers, arc(...args){numbers(...args); arcs++},
      createLinearGradient:gradient, createRadialGradient(...args){
        assert.equal(args[2], 0)
        assert.ok(args[5] > 0)
        return gradient(...args)
      },
      beginPath(){arcs = 0}, closePath(){}, fill(){fills.push(arcs)}, stroke(){contours.push(arcs)}
    }
    assert.equal(paintDockFace(ctx,296,h,face,colors,dark),true)
    assert.deepEqual(calls, ['save', [55,h/2+16], 'restore'])
    assert.deepEqual(contours, [2, 2])
    assert.deepEqual(fills, [2, 1, 1], 'a continuous base must cover the capsule before either cap')
    assert.equal(rim[0], rim.at(-1))
    assert.ok(rim[0] < rim[4])
    assert.ok(new Set(stops).size > 1)
    ctx.canvas.height = 0
    assert.equal(paintDockFace(ctx,296,h,face,colors,dark),false)
  }
})

test('Android translates H5 tabFace, including its two optical paths and spectral split', () => {
  const shader = prepareDockShader(engine)
  assert.match(shader, /float4 tabFace\(float2 p\)/)
  assert.match(shader, /ground = backdrop\(tabUv\(p \+ f.xy/)
  assert.match(shader, /label = inkAt\( tabUv\(\(p - f.xy/)
  assert.equal(shader.match(/= tabSeen\(/g)?.length, 7)
  assert.match(shader, /faceHairline\(backdrop/)
  assert.doesNotMatch(shader, /sampler|textureLod|uFront|uFaceCast|uDevicePx|uCssPx|uLightDir|\bvec[234]\b/)
  const plugin = readFileSync(new URL('../../packages/mobile-core/uni_modules/mobile-pro-glass/utssdk/app-android/GlassEffect.java', import.meta.url),'utf8')
  assert.match(plugin, /if \(inactive \|\| w <= 0 \|\| h <= 0\) \{\s+effect.resetRail\(\);\s+if \(effect.applied\) ink.setRenderEffect\(null\);\s+effect.applied = false;\s+if \(inactive\) return;/)
  for (const uniform of new Set(shader.match(/\bu[A-Z]\w+/g))) {
    assert.ok(plugin.includes('setFloatUniform("' + uniform + '"'), uniform)
  }
  assert.throws(() => prepareDockShader(engine.replace('vec4 tabFace(', 'vec4 unknown(')), /shader changed/)
})
const springs = moduleOf(engine.slice(engine.indexOf('export type Spring ='), engine.indexOf('\n}', engine.indexOf('export function stepSpring(')) + 2)
  + '\n' + engine.match(/^export const clamp = .*$/m)[0])
const reference = moduleOf(model, { './engine': springs })
const portable = moduleOf(prepareTabBarMotion(model), {
  '../../native-dock-spring': moduleOf(src('native-dock-spring'), {
    './vendor/liquid-glass/controls/glass/physics': moduleOf(src(base + 'controls/glass/physics'))
  })
})

test('Vapor follows the upstream tab model frame for frame through a tap, interruption, reversal and release', () => {
  for (const hz of [20, 60, 90, 120]) for (const [width, height, count] of [[296,58,5], [336,58,4], [416,66,3], [480,82,2]]) {
    const w = (width - 10) / count
    const size = { w:width, h:height, slots:Array.from({length:count}, (_,i) => ({x:5+(i+.5)*w, w})) }
    const paths = [reference,portable].map(m => m.createTabBarMotion(size, 0))
    let last
    const drive = (seconds, fn) => {
      for (let i=0; i<Math.round(seconds*hz); i++) {
        for (const m of paths) fn?.(m, i / (seconds * hz))
        const expected = paths[0].step(1/hz)
        last = paths[1].step(1/hz)
        assert.deepEqual(last, expected)
      }
    }
    for (const m of paths) {
      m.press({ x:size.slots.at(-1).x, y:height/2 })
      m.release(true)
    }
    drive(.15)
    assert.ok(last.up > .8 && last.lens.grow > 10)
    for (const m of paths) m.press({ x:size.slots.at(-1).x, y:height/2 })
    drive(.33, (m,t) => m.move({ x:(1-t)*width-20, y:height/2-8 }))
    drive(.21, (m,t) => m.move({ x:t*width+30, y:height+20 }))
    for (const m of paths) m.release(false)
    drive(2.5)
    assert.equal(last.moving,false)
    assert.equal(last.up,0)
    assert.equal(last.lens.x,size.slots.at(-1).x)
  }
})

// Run the native gesture adapter with a deterministic frame clock.
function harness(command = -1, bridge, viewport, webStyle = false) {
  let callback, now=0, dispose, timer, reads=0
  const active=vue.ref(0), covered=vue.ref(false), selected=[]
  const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
  const flags = webStyle === 'H5' ? { H5: true, APP: false }
    : webStyle === 'Vapor' || webStyle === 'Android'
      ? { H5: false, APP: true, VUE3_VAPOR: true, APP_HARMONY: webStyle === 'Vapor', APP_ANDROID: webStyle === 'Android' }
      : undefined
  const source = flags ? preprocess(src('use-liquid-dock'), flags, { type: 'js' }) : src('use-liquid-dock')
  // The bridge test reads both the H5 custom properties and the native
  // arguments from a single tick. Ordinary native tests strip H5 blocks.
  const { useLiquidDock } = moduleOf(webStyle || bridge ? source : source.replace(/\/\/ #ifdef H5\r?\n[\s\S]*?\/\/ #endif/g, ''), {
    vue:{...vue, onMounted(fn){ if (bridge) fn() }, onBeforeUnmount(fn){ dispose = fn }},
    './glass-physics':moduleOf(src('glass-physics')),
    './vendor/liquid-glass/glass-tab-bar-motion':portable,
    './glass-filter':{}, './glass-binding':bridge ?? {},
    './frame-scheduler':{ createFrameScheduler(render) {
      return {get pending(){return !!callback},schedule(){callback=render},cancel(){callback=undefined}}
    }}
  }, {Date:{now:()=>now},uni:{getWindowInfo(){reads++;return {windowWidth:360}}},document:{ getElementById:()=>null },
    setTimeout(fn){timer=fn;return 1},clearTimeout(){timer=undefined}})
  const dock=useLiquidDock({
    fluid:'travel', active:()=>active.value, key:()=>String(active.value),
    covered:()=>covered.value, count:()=>4, width:()=>336,height:()=>62,viewport,
    isAction:i=>i===command,hasLabel:i=>i!==command,enabled:()=>true,glass:()=>true,
    palette:()=>({page:0xeff1f5,track:0xfafbfc,label:0x0f6b5b}),
    select:i=>{selected.push(i);active.value=i}
  })
  const point=(x,y=730)=>({clientX:x,clientY:y})
  return {dock, selected, covered, dispose,
    prepare(){const fn=timer;timer=undefined;fn?.()},
    start:x=>dock.touchStart({touches:[point(x)]}),
    move:(x,y)=>dock.touchMove({touches:[point(x,y)]}),
    end:x=>dock.touchEnd({changedTouches:[point(x)]}),
    wait(ms){now+=ms},
    run(n,ms=16){for(let i=0;i<n;i++){now+=ms;const frame=callback;callback=undefined;frame?.()}},
    get windowReads(){return reads},
    get pending(){return !!callback}
  }
}
test('web releases a resting identity transform and keeps translations and travelling frames', () => {
  const h = harness(-1, undefined, undefined, true)
  assert.equal(h.dock.style.value.transform, 'none')
  h.start(55)
  h.run(12)
  assert.match(h.dock.style.value.transform, /scaleX\(/)
  h.move(138)
  h.end(138)
  h.run(180)
  assert.match(h.dock.style.value.transform, /^translateX\([1-9]/)
  h.start(137)
  h.move(56)
  h.end(56)
  h.run(180)
  assert.equal(h.dock.style.value.transform, 'none')
})
test('the H5 build and Vapor resolve the same irregular input and release timeline', () => {
  const web = harness(-1, undefined, undefined, 'H5'), native = harness(-1, undefined, undefined, 'Vapor')
  for (const action of [
    h => h.start(62), h => h.run(1, 67), h => h.move(200), h => h.wait(53),
    h => h.move(142), h => h.run(1, 42), h => h.wait(39), h => h.end(133),
    h => h.run(1, 30), h => h.run(1, 108), h => h.run(1, 2100)
  ]) {
    action(web)
    action(native)
    assert.equal(web.dock.style.value.transform, native.dock.style.value.transform)
    assert.equal(web.dock.railTransform.value, native.dock.railTransform.value)
    assert.deepEqual(web.selected, native.selected)
  }
  assert.equal(native.dock.readInputPhase(), 2)
})
test('late native frames and a MOVE followed by UP between draws retain the official spring phase', () => {
  const steady = harness(), busy = harness(-1, undefined, () => 360)
  for (const h of [steady, busy]) h.start(60)
  steady.run(6,15)
  busy.run(1,90)
  assert.deepEqual(busy.dock.face.value, steady.dock.face.value)
  assert.equal(busy.dock.railTransform.value, steady.dock.railTransform.value)
  for (const h of [steady, busy]) h.move(78)
  steady.run(8,15)
  busy.wait(120)
  for (const h of [steady, busy]) {
    h.end(78)
    h.run(1)
    assert.ok(h.dock.face.value.x > 60)
  }
  assert.deepEqual(busy.dock.face.value, steady.dock.face.value)
  assert.equal(busy.dock.railTransform.value, steady.dock.railTransform.value)
  assert.equal(busy.windowReads, 0)
  assert.equal(steady.windowReads, 1)
  steady.run(150)
  busy.run(1, 2400)
  assert.equal(busy.pending, false)
  assert.equal(busy.dock.face.value, undefined)
  assert.deepEqual(busy.dock.restingStyle.value, steady.dock.restingStyle.value)
  assert.equal(busy.dock.railTransform.value, steady.dock.railTransform.value)
})
test('a draw in the same millisecond as UP does not shift the lens or the rail', () => {
  const same = harness(), next = harness()
  for (const h of [same, next]) {
    h.start(60)
    h.run(30)
    h.move(77.5)
    h.run(25)
    h.move(92)
    h.wait(37)
    h.end(92)
  }
  same.run(1, 0)
  for (let i = 0; i < 8; i++) {
    same.run(1)
    next.run(1)
    assert.deepEqual(same.dock.face.value, next.dock.face.value)
    assert.equal(same.dock.railTransform.value, next.dock.railTransform.value)
  }
})

test('a delayed release draw does not lower the glass for the entire interval before arrival', () => {
  const steady = harness(), busy = harness()
  for (const h of [steady, busy]) {
    h.start(60)
    h.run(24)
    h.move(93)
    h.run(48)
    h.end(93)
  }
  for (let i = 0; i < 6; i++) {
    steady.run(3, 16)
    busy.run(1, 48)
    assert.deepEqual(busy.dock.face.value, steady.dock.face.value)
    assert.equal(busy.dock.railTransform.value, steady.dock.railTransform.value)
  }
})

test('H5 and Vapor keep the resting fill centred on the optical track including the rail border', () => {
  for (const renderer of ['H5', 'Vapor', 'Android']) {
    const { dock } = harness(-1, undefined, undefined, renderer)
    for (const style of renderer === 'H5' ? [dock.style] : [dock.style, dock.restingStyle, dock.raisedStyle]) {
      const { top, left, height, width } = style.value
      const border = 1
      assert.equal(border + parseFloat(top), 4)
      assert.equal(border + parseFloat(top) + parseFloat(height) / 2, 62 / 2)
      assert.equal(border + parseFloat(left) + parseFloat(width) / 2, 8 + 80 / 2)
    }
    if (renderer !== 'H5') {
      assert.equal(dock.restingStyle.value.height, '54px')
      assert.equal(dock.restingStyle.value.left, dock.raisedStyle.value.left)
    }
  }
})

test('a dock follows and magnifies the moving tab, then lands under the finger with a single navigation', async () => {
  const h=harness()
  const rest=h.dock.railTransform.value
  h.start(57)
  h.run(14)
  assert.notEqual(h.dock.railTransform.value,rest)
  assert.match(h.dock.inkStyle(0).transform,/scale\(1\.15/)
  h.move(302)
  h.run(6)
  h.move(219)
  h.end(219)
  await vue.nextTick()
  assert.deepEqual(h.selected,[2])
  assert.equal(h.dock.suppressClick(),true)
  h.run(140)
  assert.equal(h.pending,false)
  assert.equal(h.dock.refracting.value,false)
  assert.equal(h.dock.railTransform.value,rest)
  // Four slots inside the React rail's 8px insets, plus 4px overhang at each end.
  assert.equal(h.dock.style.value.width, '88px')
  assert.equal(h.dock.style.value.height, '54px')
  assert.match(h.dock.style.value.transform,/translateX\(160px\) scaleX\(1\) scaleY\(1\)/)
})

test('Android commits the rail and foreground together on the H5 timeline and releases both when covered', async () => {
  const web = harness(-1, undefined, undefined, 'H5')
  const frames = []
  const h = harness(-1, {
    bindGlass(_bar, _id, enabled) { assert.equal(enabled, false); return 1 },
    paintGlassDock(...args) { frames.push(args); return 1 }
  })
  try {
    h.start(60)
    web.start(60)
    for (let i = 0; i < 80; i++) {
      for (const target of [web, h]) {
        if (i === 12) target.move(182)
        if (i === 22) target.end(182)
        target.run(1)
      }
      await vue.nextTick()
      const style = h.dock.style.value
      const up = Number(style['--mobile-dock-up'])
      if (up <= .002) break
      const [tx, ty, sx, sy] = frames.at(-1).slice(16)
      assert.equal(web.dock.railTransform.value,
        'translateX(' + tx.toFixed(3) + 'px) translateY(' + ty.toFixed(3) +
        'px) scaleX(' + sx.toFixed(5) + ') scaleY(' + sy.toFixed(5) + ')')
      assert.equal(h.dock.railTransform.value, 'translateX(0px) translateY(0px) scaleX(1) scaleY(1)')
      assert.deepEqual(frames.at(-1).slice(0, 16), [
        h.dock.inkId, 320, Number(style['--mobile-dock-center']) - 8, Number(style['--mobile-dock-width']),
        Number(style['--mobile-dock-height']), up, 1 + reference.TAB_BAR.magnify * Number(style['--mobile-dock-size']), false,
        Number(style['--mobile-dock-size']), 62, 0xeff1f5, 0xfafbfc, 0x0f6b5b, 15, 4, h.dock.barId
      ])
      assert.equal(h.dock.inkStyle(0).transform, 'scale(1)')
      assert.equal(h.dock.raisedStyle.value.opacity, Math.min(1, up / .25))
      assert.equal(h.dock.restingStyle.value.opacity, up >= .25 ? 0 : 1)
      assert.equal(h.dock.restingStyle.value.transform, style.transform)
    }
    assert.ok(frames.length > 22)
    assert.equal(frames.at(-1)[1], 0)
    h.start(60)
    h.run(9)
    await vue.nextTick()
    assert.equal(frames.at(-1)[1], 320)
    h.covered.value = true
    await vue.nextTick()
    assert.equal(frames.at(-1)[1], 0)
    assert.equal(h.dock.restingStyle.value.opacity, 1)
  } finally { h.dispose() }
})

test('a retained Android or Harmony dock is covered until its own page returns', () => {
  const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
  const setup = parse(coreSource('components/MobileBottomNav.vue')).descriptor.scriptSetup.content
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const source = preprocess(setup, { APP: true, VUE3_VAPOR: true, [target]: true }, { type: 'js' })
    const hooks = source.split('\n').filter(line => /^(const dockPageVisible = |onPage(?:Hide|Show)\()/.test(line))
    const covered = source.match(/covered: (\(\) => \{[^}]*\})/)[1]
    let hide, show
    const covers = vue.ref(0)
    const dock = moduleOf([...hooks, 'export const covered = ' + covered].join('\n'), {}, {
      ref: vue.ref, covers, detach() {}, onPageHide(fn) { hide = fn }, onPageShow(fn) { show = fn }
    })
    assert.equal(dock.covered(), false)
    hide()
    assert.equal(dock.covered(), true)
    covers.value = 1
    show()
    assert.equal(dock.covered(), true)
    covers.value = 0
    assert.equal(dock.covered(), false)
  }
})

test('Android retries a missed dock clear on return without erasing a newer gesture', async () => {
  for (const resume of ['idle', 'press', 'unmount']) {
    const frames = []
    let visible = true
    const h = harness(-1, {
      bindGlass() { return 1 },
      paintGlassDock(...args) { frames.push(args); return visible ? 1 : -1 }
    })
    h.prepare()
    h.start(60)
    h.run(9)
    await vue.nextTick()
    assert.ok(frames.at(-1)[3] > 0)
    visible = false
    h.covered.value = true
    await vue.nextTick()
    const clear = [h.dock.inkId, 0, 0, 0, 0, 0, 1, false]
    assert.deepEqual(frames.at(-1), clear)
    assert.equal(h.dock.shader.value, false)
    assert.equal(h.pending, false)
    visible = true
    h.covered.value = false
    await vue.nextTick()
    if (resume === 'press') { h.start(140); h.run(8) }
    if (resume === 'unmount') h.dispose()
    const count = frames.length
    await vue.nextTick()
    if (resume === 'idle') {
      assert.deepEqual(frames.slice(count), [clear])
      h.prepare()
      assert.equal(frames.length, count + 1)
    } else if (resume === 'press') {
      assert.ok(frames.at(-1)[3] > 0)
      assert.ok(frames.slice(count).every(frame => frame[1] > 0))
    } else assert.equal(frames.length, count)
    if (resume !== 'unmount') h.dispose()
  }
})

test('Android prepares without drawing, coalesces a steady hold and resumes on a single MOVE', async () => {
  const frames = []
  const h = harness(-1, {
    bindGlass(){ return 1 },
    paintGlassDock(...args){frames.push(args);return 1}
  })
  try {
    h.prepare()
    assert.deepEqual(frames, [[h.dock.inkId, 320, 0, 0, 0, 0, 1, false]])
    assert.equal(h.dock.shader.value, false)
    h.start(60)
    const tick = async n => {
      for (let i=0; i<n; i++) { h.run(1); await vue.nextTick() }
    }
    await tick(300)
    const count = frames.length
    assert.equal(h.dock.shader.value, true)
    // Android coalesces held lens positions within 0.0001px of its last submission.
    assert.ok(Math.abs(frames.at(-1)[2] - 40) < .0001)
    await tick(100)
    assert.equal(frames.length, count)
    assert.equal(h.pending, true)
    h.dock.touchMove({ touches:[], changedTouches:[{clientX:78,clientY:730}] })
    await tick(6)
    assert.ok(frames.at(-1)[2] > 50)
    h.end(78)
    await tick(150)
    assert.equal(frames.at(-1)[1], 0)
    assert.equal(h.dock.shader.value, false)
    assert.equal(h.pending, false)
  } finally { h.dispose() }
})

test('a shaderless lens applies the same zoom only to content under its moving cap', () => {
  const h = harness()
  h.start(60)
  h.run(30)
  const zoom = index => Number(h.dock.inkStyle(index).transform.match(/scale\(([\d.]+)\)/)[1])
  assert.equal(zoom(0), 1.16)
  assert.equal(zoom(1), 1)
  h.move(100)
  h.run(180)
  assert.ok(zoom(0) > 1 && zoom(0) < 1.16)
  assert.equal(zoom(0), zoom(1))
  assert.equal(zoom(2), 1)
  h.dock.cancel()
  h.run(180)
  assert.equal(zoom(0), 1)
  assert.equal(zoom(1), 1)
  assert.deepEqual(h.selected, [])
})
test('Vapor releases the selected slot once on touchend while H5 retains its click path', () => {
  for (const target of ['Vapor', 'H5']) {
    const h = harness(2, undefined, () => 360, target)
    h.start(140)
    h.end(140)
    assert.deepEqual(h.selected, target === 'Vapor' ? [1] : [])
    assert.equal(h.dock.suppressClick(), target === 'Vapor')
    h.start(220)
    h.end(220)
    assert.equal(h.dock.suppressClick(), false)
    assert.deepEqual(h.selected, target === 'Vapor' ? [1] : [])
    h.dispose()
  }
})
test('tap-only actions, vertical scroll, cancellation and a covering sheet never trigger a drag route', async () => {
  for (const reason of ['action','scroll','cancel','sheet']) {
    const h=harness(2)
    h.start(57)
    h.run(9)
    if (reason==='scroll') h.move(58,620)
    else h.move(221)
    if (reason==='cancel') h.dock.cancel()
    if (reason==='sheet') {h.covered.value=true;await vue.nextTick()}
    h.end(221)
    h.run(160)
    assert.deepEqual(h.selected,[],reason)
    assert.equal(h.dock.refracting.value,false)
    assert.equal(h.pending,false)
    assert.match(h.dock.style.value.transform,/translateX\(0px\) scaleX\(1\) scaleY\(1\)/)
  }
})

test('a cached Vapor dock resumes raised glass after a separate route returns', async () => {
  const h = harness(-1, undefined, () => 360, 'Vapor')
  h.start(140)
  h.run(4)
  h.end(140)
  h.dock.remember('1')
  h.covered.value = true
  await vue.nextTick()
  assert.equal(h.dock.refracting.value, false)
  h.wait(40)
  h.covered.value = false
  await vue.nextTick()
  h.run(1)
  assert.ok(h.dock.cover.value > 0)
  h.run(150)
  assert.equal(h.dock.cover.value, 0)
  assert.deepEqual(h.selected, [1])
  h.dispose()
})

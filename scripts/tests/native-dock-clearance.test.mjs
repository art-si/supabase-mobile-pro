import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'

const read = path => coreSource(path)
const workspace = read('components/MobileWorkspace.vue')
const focus = read('form-focus.ts')
const ref = value => ({ value })
const computed = fn => ({ get value() { return fn() } })

test('only an opted-in Harmony scrolling page puts the nav clearance after its content', () => {
  const code = workspace.slice(workspace.lastIndexOf('// #ifdef APP && VUE3-VAPOR', workspace.indexOf('const insetInsideScroll =')), workspace.indexOf('const emit ='))
  for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
    const inside = Function('props', 'computed', glassScript(code, platform) + '\nreturn insetInsideScroll.value')
    for (const reserveBottomNav of [true, false]) {
      for (const scrollBehindNav of [true, false]) {
        assert.equal(inside({reserveBottomNav, scrollBehindNav}, computed),
          platform === 'APP_HARMONY' && reserveBottomNav && scrollBehindNav)
      }
    }
  }
  assert.match(workspace, /'mobile-workspace__scroll-body--above-nav': reserveBottomNav && !insetInsideScroll/)
  assert.match(workspace, /<slot \/>\s*<!-- #ifdef APP-HARMONY -->\s*<view v-if="insetInsideScroll" class="mobile-workspace__nav-space"/)
  const margin = workspace.match(/\.mobile-workspace__scroll-body--above-nav \{\s*margin-bottom: ([^;]+);/)[1]
  const height = workspace.match(/\.mobile-workspace__nav-space \{\s*height: ([^;]+);/)[1]
  assert.equal(margin, height)
  assert.equal(height, 'calc(var(--mobile-workbench-nav-space, 76px) + var(--mobile-safe-bottom, 0px))')
  assert.match(workspace, /if \(props\.reserveBottomNav\) \{\s*const height = nativeWorkbenchRailHeight\(styles, display\?\.settings\.dock === '固定'\)\s*styles\['--mobile-workbench-nav-space'\] = \(height \+ 12\) \+ 'px'/)
})

test('a workbench font change resizes the final scroll reserve together with the glass rail', () => {
  const source = read('native-style-tokens.ts')
  const compiled = ts.transpileModule(source, {compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022}}).outputText
  const {nativeWorkbenchRailHeight} = Function('exports', compiled + '\nreturn exports')({})
  const vars = {}
  const reserve = fixed => nativeWorkbenchRailHeight(vars, fixed) + 12
  assert.deepEqual([reserve(false), reserve(true)], [74, 72])
  vars['--mobile-type-input'] = '24px'
  vars['--mobile-type-nav'] = '18px'
  assert.deepEqual([reserve(false), reserve(true), reserve(false)], [90, 72, 90])
  vars['--mobile-type-nav'] = '24px'
  assert.equal(reserve(true), 76)
})

function simulateEdit({dockTop, bottom, scale = 1, enabled = true, group = true, top = 250, shrink = true}) {
  const code = focus.slice(focus.indexOf('function useFieldKeyboard'), focus.indexOf('/** Keep a page-based editor'))
  const body = ts.transpileModule(glassScript(code, 'H5').replaceAll('export function', 'function'), {
    compilerOptions: {target: ts.ScriptTarget.ES2022}
  }).outputText
  const moves = []
  const element = (id, top, bottom) => ({
    getBoundingClientRect: () => ({top, bottom, height: bottom - top}),
    style: {removeProperty() {}},
    scrollIntoView: mode => moves.push([id, mode.block])
  })
  const elements = {
    schedule: element('schedule', top, bottom),
    start: element('start', top + 20, top + 60),
    end: element('end', bottom - 20, bottom),
    actions: element('actions', dockTop, dockTop + 65)
  }
  const window = {innerHeight: shrink ? 482 : 722, visualViewport: {height:482, offsetTop:0, scale}}
  const document = {getElementById: key => elements[key], activeElement:{closest: () => element('remark', 370, bottom-40)}}
  let run
  const watch = (sources, callback) => {
    if (Array.isArray(sources)) run = () => callback(sources.map(s=>s.value), null, () => {})
  }
  const use = Function('ref','computed','window','document','watch','requestAnimationFrame',
    body + '\nreturn usePageFieldKeyboard')(ref, computed, window, document, watch, cb=>cb())
  const api = use(() => enabled, {
    dockId:'actions', group:group ? {headingId:'schedule',startId:'start',endId:'end'} : undefined
  })
  api.fieldKeyboard(240,'remark')
  run?.()
  return {moves, inset:api.keyboardInset.value, pan:api.adjustPosition}
}

test('a grouped field can fit the reduced H5 viewport yet still run under the action dock', () => {
  const result = simulateEdit({dockTop:417, bottom:456})
  assert.deepEqual(result, {moves:[['schedule','start']], inset:0, pan:false})
  assert.deepEqual(simulateEdit({dockTop:417, bottom:400}).moves, [])
  assert.deepEqual(simulateEdit({dockTop:417, bottom:540, top:30}).moves, [['remark','start']])
  assert.equal(simulateEdit({dockTop:417, bottom:540, shrink:false}).inset, 240)
})

test('avoid scrolling zoomed, closed or independently managed forms', () => {
  for (const options of [{scale:2}, {enabled:false}, {group:false}]) {
    assert.deepEqual(simulateEdit({dockTop:417, bottom:540, ...options}).moves, [])
  }
})

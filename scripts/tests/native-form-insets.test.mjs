import { coreSource } from '../mobile-core-source.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {glassScript} from './glass-platform.mjs'

const read = path => readFileSync(new URL('../../'+path, import.meta.url), 'utf8')
const source = coreSource('components/MobileBottomSheet.vue')
const code = source.slice(source.indexOf('const insetForm ='), source.indexOf('const stops = useSheetStops'))
function load(platform) {
  const {outputText} = ts.transpileModule(glassScript(code, platform), {
    compilerOptions:{target:ts.ScriptTarget.ES2022}
  })
  const make = Function('props','computed','glassDrawer','preferenceDrawer','fittedMenu','systemInsets',
    outputText+'\nreturn stopHeight(789)')
  const systemInsets = {value:{'--mobile-safe-top':'39px','--mobile-safe-bottom':'28px'}}
  return (props,glass=true)=>make(props, reader=>({value:reader()}),{value:glass},{value:false},{value:false},systemInsets)
}

test('Vapor tall glass forms measure the same 90% content stop as H5',()=>{
  const props = {tall:true,contentInsets:true}
  const viewport = load('APP_HARMONY')
  assert.equal(viewport(props),722)
  assert.ok(Math.abs(722-viewport(props)*.9-72.2)<.01)
  for(const change of [{contentInsets:false},{picker:true},{keyboardHeight:258},
    {headerActions:true},{snapPoints:[.45,.85]}])assert.equal(viewport({...props,...change}),789)
  assert.equal(viewport(props,false),789)
  assert.equal(load('H5')(props),789)
  const android = load('APP_ANDROID')
  assert.equal(android(props),722)
  assert.equal(android({...props,keyboardHeight:270}),789)
  assert.equal(android({...props,contentInsets:false}),789)
  assert.match(source,/height: Math.min\(available, stopHeight\(height\) \* \(stops.drag.value \|\| sheetSnap.value\)\)/)
})

test('calendar and time pickers deduct system insets once for a single requested stop',()=>{
  const picker = {picker:true,initialSnap:.9,contentInsets:true}
  const viewport = load('APP_HARMONY')
  assert.equal(viewport(picker),722)
  assert.equal(viewport({...picker,fitHeight:610}),789)
  for (const fitHeight of [420, 612]) {
    const fitted = {picker:true,fitHeight,contentInsets:true}
    assert.equal(viewport(fitted),722)
    assert.equal(viewport({...fitted,contentInsets:false}),789)
    assert.equal(viewport({...fitted,keyboardHeight:240}),789)
    assert.equal(viewport(fitted,false),789)
    assert.equal(load('APP_ANDROID')(fitted),722)
  }
  assert.equal(viewport({...picker,keyboardHeight:290}),789)
  assert.equal(load('APP_ANDROID')({...picker,initialSnap:.75}),722)
  assert.equal(load('APP_ANDROID')({...picker,fitHeight:610}),789)
  assert.equal(load('APP_ANDROID')({...picker,keyboardHeight:290}),789)
  assert.match(coreSource('components/MobileMultiChoice.vue'), /picker content-insets :initial-snap="0.75"/)
  assert.equal(viewport(picker,false),789)
  const calendar = coreSource('components/MobileCalendarDate.vue')
  assert.match(calendar, /root-portal content-insets/)
  assert.match(coreSource('components/MobileTimePicker.vue'), /picker content-insets :fit-height="420"/)
  assert.match(calendar, /'mobile-calendar__number--round': glass && cell.value === selected/)
  assert.equal((calendar.match(/class="mobile-calendar__step" variant="icon" :glass-material="toolMaterial"/g)||[]).length,4)
  assert.match(calendar, /const toolMaterial = inlineActions \? undefined : 'clear'/)
  assert.match(calendar, /\.mobile-calendar__step\.mobile-action\s*\{[^}]*width: 44px; height: 44px;/)
  assert.match(calendar, /\.mobile-calendar__step\.mobile-action \{[^}]*min-height: 44px/)
})

test('calendar year and month stay unpainted links between the glass step buttons on every renderer', () => {
  const calendar = coreSource('components/MobileCalendarDate.vue')
  const buttons = calendar.match(/<MobileAction\s+[^>]*class="mobile-calendar__period-button\b[^>]*>/g) ?? []
  assert.equal(buttons.length, 4)
  for (const [i, button] of buttons.entries()) {
    const panel = i % 2 ? 'month' : 'year'
    assert.match(button, /\svariant="link"/)
    assert.doesNotMatch(button, /:variant=|glass-material|glass-tint|\btone=/)
    assert.ok(button.includes(`:aria-expanded="panel === '${panel}'"`))
    assert.ok(button.includes(`@click="togglePanel('${panel}')"`))
  }
  assert.match(calendar, /\.mobile-calendar__period-button\.mobile-action\s*\{[^}]*min-height:\s*44px;\s*min-width:\s*44px/)
})

test('inset search keeps its horizontal gutters while the keyboard animates',()=>{
  const viewport = load('APP_HARMONY')
  const props = {glassControls:true,contentInsets:true,refreshable:true}
  assert.equal(viewport(props),722)
  assert.equal(viewport({...props,keyboardHeight:302}),789)
  assert.match(source, /'mobile-sheet__toolbar--form': insetForm && glassControls/)
  const css = source.match(/\.mobile-sheet__toolbar--form\s*\{([^}]+)\}/)[1]
  assert.match(css,/padding-left: var\(--sheet-left, 24px\)/)
  assert.match(css,/padding-right: var\(--sheet-right, 24px\)/)
})

test('Vapor short comment sheets use the 60% content stop only when opted in',()=>{
  const viewport=load('APP_HARMONY')
  const props={tall:false,contentInsets:true}
  assert.equal(viewport(props),722)
  assert.ok(Math.abs(722-viewport(props)*.6-288.8)<.01)
  for(const change of [{contentInsets:false},{picker:true},{keyboardHeight:270},
    {headerActions:true},{snapPoints:[.6,.9]}])assert.equal(viewport({...props,...change}),789)
  assert.equal(viewport({tall:false}),789)
  assert.equal(viewport(props,false),789)
  assert.equal(load('H5')(props),789)
  const android = load('APP_ANDROID')
  assert.equal(android(props),722)
  assert.equal(android({...props,keyboardHeight:270}),789)
  assert.equal(android({...props,contentInsets:false}),789)
  assert.match(source,/mobile-sheet__close--preference': preferenceDrawer \|\| insetForm/)
})

test('a form retains the shared drag handle and excludes the gesture inset from its footer',()=>{
  assert.match(source,/mobile-sheet__grip--preference': insetDrawer/)
  assert.match(source,/mobile-sheet__footer--form': insetForm/)
  const footer = source.match(/\.mobile-sheet__footer--form\s*\{([^}]+)\}/)[1]
  for (const [edge, token, fallback] of [['left','left',24], ['right','right',24], ['top','footer-top',12], ['bottom','footer-bottom',18]]) {
    assert.ok(footer.includes(`padding-${edge}: var(--sheet-${token}, ${fallback}px);`))
  }
  assert.doesNotMatch(footer, /safe-bottom/)
  assert.match(source,/\.mobile-sheet__header--form\s*\{ padding-bottom: var\(--sheet-heading-bottom, 10px\);/)
})

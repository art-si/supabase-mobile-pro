import { coreSource } from '../mobile-core-source.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8')
const source=()=>coreSource('components/MobileBottomSheet.vue')
const load=()=>{
  const {outputText}=ts.transpileModule(coreSource('native-preference-sheet.ts'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  })
  const api={}
  Function('exports',outputText)(api)
  return api.nativePreferenceSheetMaterial
}
const themes={
  light:{'--mobile-workspace-surface':'#ffffff','--mobile-workspace-canvas':'#f5f7f5',
    '--mobile-workspace-ink':'#182d27','--mobile-workspace-search-surface':'#edf2ee'},
  dark:{'--mobile-workspace-surface':'#1a2822','--mobile-workspace-canvas':'#111c19',
    '--mobile-workspace-ink':'#eaf2ee','--mobile-workspace-search-surface':'#24362d'},
}
const selected={surfaceVariant:'preferences'}
const channels=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))

test('the Fishing notification settings host deliberately opts in to the shared material',()=>{
  const page=read('modules/supabase-mobile-fishing/src/pages/notifications/index.vue')
  assert.match(page,/<MobileBottomSheet\s+v-model="settingsOpen"[^>]*surface-variant="preferences"/)
  assert.match(source(),/\/\/ #ifdef APP-HARMONY\s+import \{ nativePreferenceSheetMaterial \}/)
})
test('glass-on preference sheet has an opaque, themed grey volume in both appearances',()=>{
  const treatment=load()
  for(const [theme,palette] of Object.entries(themes)){
    const result=treatment(selected,true,palette)
    assert.match(result.surface,/^#[\da-f]{6}$/)
    assert.notEqual(result.surface,palette['--mobile-workspace-surface'])
    assert.equal(result.plainClose,undefined,'reuse existing glass close button')
    for(const [i,value] of channels(result.surface).entries()){
      const floor=theme==='light' ? 238 : [16,25,21][i]
      const ceil=theme==='light' ? 244 : [22,31,28][i]
      assert.ok(value>=floor&&value<=ceil,JSON.stringify({theme,value,result}))
    }
  }
})
test('glass-off keeps the current sheet color and uses a light non-optical dismissal plate',()=>{
  const treatment=load()
  for(const palette of Object.values(themes)){
    assert.deepEqual(treatment(selected,false,palette),{plainClose:palette['--mobile-workspace-search-surface']})
    const base={...palette}
    delete base['--mobile-workspace-search-surface']
    const inset=palette['--mobile-workspace-search-surface']
    assert.deepEqual(treatment(selected,false,{...base,'--tms-surface-soft':inset}),{plainClose:inset})
    const fallback=treatment(selected,false,base)
    assert.match(fallback.plainClose,/^#[\da-f]{6}$/)
    assert.notEqual(fallback.plainClose,base['--mobile-workspace-surface'])
    assert.equal(fallback.surface,undefined)
  }
  assert.equal(treatment(selected,false,{'--mobile-workspace-search-surface':'rgba(125,125,125,0.1)'}),undefined)
  assert.equal(treatment(selected,false,{...themes.dark,'--mobile-workspace-muted':'#224033'}),undefined)
})
test('only unanchored non-picker preferences surfaces are affected; dubious colors keep the baseline',()=>{
  const treatment=load()
  for(const ineligible of [{}, {...selected,fullscreen:true}, {...selected,tall:true}, {...selected,picker:true},
    {...selected,anchored:true}, {...selected,keyboardHeight:173}]){
    for(const glass of [false,true])assert.equal(treatment(ineligible,glass,themes.light),undefined)
  }
  assert.equal(treatment(selected,true,{...themes.light,'--mobile-workspace-surface':'rgba(255,255,255,0.4)'}),undefined)
  assert.equal(treatment(selected,true,{...themes.light,'--mobile-workspace-ink':'#c9cccc'}),undefined)
})
test('preference styling does not change dismissal availability or the native click path',()=>{
  const component=source()
  assert.match(component,/function close\(\) \{\s*if \(visible.value && !props.busy\) visible.value = false/)
  const template=component.slice(component.indexOf('<template>'),component.indexOf('<MobileSheetFrame v-if='))
  const close=template.match(/<MobileAction\b[^>]*class="mobile-action mobile-action--icon mobile-sheet__close"[^>]*>/)?.[0]
  assert.ok(close)
  assert.match(close,/v-if="!headerActions"/)
  assert.match(close,/:style="nativePreferenceCloseStyle"/)
  assert.match(close,/role="button" :tabindex="busy \? -1 : 0" :disabled="busy" :aria-label="closeLabel"/)
  assert.match(close,/@click="close"/)
  assert.match(component,/drawerCloseGlyph = computed\(\(\) => glassDrawer\.value && !reducedMotion\.value/)
  assert.match(component,/strokeImage\('M6 6L18 18M18 6L6 18', [^\n]*, 2\.3\)/)
  assert.match(template,/<image v-if="drawerCloseGlyph"[^>]+aria-hidden="true"[^>]*>\s*<MobileIcon v-else name="close"/)
  assert.match(component,/\.mobile-sheet__close-glyph \{ width: 18px; height: 18px;[^}]*pointer-events: none;/)
  const editor=coreSource('components/MobileThemeColorSheet.vue')
  assert.match(editor,/<MobileBottomSheet\b[^>]*header-actions[^>]*initial-focus="\.color-editor__cancel"/)
  assert.match(editor,/<MobileAction\b[^>]*class="color-editor__cancel"[^>]*aria-label="取消自定义颜色"[^>]*@click="visible = false"/)
  assert.match(component,/min-width: var\(--mobile-sheet-close-size, 44px\);\s*min-height: var\(--mobile-sheet-close-size, 44px\)/)
  assert.match(template,/:style="\[panelSize, nativePreferenceContentStyle\]"/)
  for(const area of ['header','toolbar','footer']){
    assert.match(template,new RegExp('class="mobile-sheet__'+area+'" :style="nativePreferenceContentStyle"'))
  }
})


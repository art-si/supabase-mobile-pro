import { coreSource } from '../mobile-core-source.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const component=coreSource('components/MobileSegmented.vue')
const host=readFileSync(new URL('../../modules/supabase-mobile-fishing/src/components/spots/SpotsView/index.vue',import.meta.url),'utf8')
const keyboard=coreSource('action-keyboard.ts')
const shared=keyboard.slice(keyboard.indexOf('function segmentKeyIndex('),keyboard.indexOf('function consumeActionKey('))
  + component.slice(component.indexOf('function onKeyDown('),component.indexOf('function onKeyUp('))
const code=ts.transpileModule(shared,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
const make=Function('props','glass','linear','group','preventActionKey','elementOf','select',code+';return onKeyDown')

test('unselected segments announce the same alternative action in fixed and loop layouts',()=>{
  for(const source of ['options[0]', 'options[1]', 'options[2]', 'option']){
    const label=`:aria-label="${source}.value !== modelValue ? ${source}.actionLabel : undefined"`
    assert.equal(component.split(label).length-1,source==='option'?2:1)
  }
})

function simulate(settings,keys, count=5) {
  const options=['全部','自然水域','水库','钓场','其他'].slice(0,count).map(value=>({value}))
  const changes=[],states=[]
  let focus=0, model=options[0]?.value
  const elements=options.map((_,index)=>({focus:()=>{focus=index}}))
  const listener=make({options,...settings},{value:settings.glass},{value:settings.linear??true},{value:{querySelectorAll:()=>elements}},
    e=>e.key==='Enter'||e.key===' ',r=>r,nullishSelect)
  function nullishSelect(value){if(model!==value){changes.push(value);model=value}}
  for(const key of keys){
    let prevented=false
    listener({key,isComposing:settings.isComposing,preventDefault:()=>{prevented=true}},focus)
    states.push([focus,model,prevented])
  }
  return {states,changes}
}

test('water type alone explicitly opts into immediate horizontal arrow selection',()=>{
  const waterType=host.match(/<MobileSegmented\b[^>]*label="水域类型"[^>]*\/>/)?.[0]||''
  assert.match(waterType,/keyboard-activation="automatic"/)
  assert.match(component,/keyboardActivation\?: 'automatic' \| 'manual'/)
  assert.match(component,/role="group"[\s\S]+role="button"[\s\S]+aria-pressed/)
})

test('horizontal immediate policy is identical with glass off, enabled, or wrapped',()=>{
  const seq=['ArrowRight','ArrowLeft','ArrowLeft','ArrowRight','ArrowDown','ArrowUp']
  for(const glass of [false,true]) for(const linear of [false,true]){
    const actual=simulate({glass,linear,keyboardActivation:'automatic'},seq)
    assert.deepEqual(actual.changes,['自然水域','全部','其他','全部'])
    assert.deepEqual(actual.states,[[1,'自然水域',true],[0,'全部',true],[4,'其他',true],[0,'全部',true],[0,'全部',false],[0,'全部',false]])
  }
})

test('Home and End move focus, but do not unexpectedly submit; the next direction wraps',()=>{
  for(const glass of [false,true]){
    const actual=simulate({glass,keyboardActivation:'automatic'},['End','Home','ArrowRight','End','ArrowRight'])
    assert.deepEqual(actual.states,[[4,'全部',true],[0,'全部',true],[1,'自然水域',true],[4,'自然水域',true],[0,'全部',true]])
    assert.deepEqual(actual.changes,['自然水域','全部'])
  }
})

test('untouched legacy consumers retain their keyboard behavior; explicit manual never auto-activates',()=>{
  const seq=['ArrowRight','ArrowUp']
  assert.deepEqual(simulate({glass:true},seq).states,[[1,'自然水域',true],[0,'全部',true]])
  assert.deepEqual(simulate({glass:false},seq).states,[[1,'全部',true],[1,'全部',false]])
  for(const glass of [false,true]){
    assert.deepEqual(simulate({glass,keyboardActivation:'manual'},seq).states,[[1,'全部',true],[1,'全部',false]])
    assert.deepEqual(simulate({glass,keyboardActivation:'automatic',vertical:true},['ArrowDown']).changes,['自然水域'])
  }
})

test('disabled, composing and empty groups leave focus, business state and scroll untouched',()=>{
  for(const glass of [false,true]) for(const settings of [{disabled:true},{isComposing:true}]){
    assert.deepEqual(simulate({glass,keyboardActivation:'automatic',...settings},['ArrowRight','End']),{
      states:[[0,'全部',false],[0,'全部',false]],changes:[]
    })
  }
  assert.deepEqual(simulate({glass:true,keyboardActivation:'automatic'},['ArrowRight'],0),{states:[[0,undefined,false]],changes:[]})
})

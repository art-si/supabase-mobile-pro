import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import ts from 'typescript'

const source=coreSource('components/MobileCheckbox.vue')
function adaptedCheckbox(vapor, disabled=false, props={}, glass=true){
  const enabled={H5:true,'VUE3-VAPOR':vapor}
  const branches=[true]
  const js=source.match(/<script setup[^>]*>([\s\S]*?)<\/script>/)[1].split('\n').filter(line=>{
    const marker=line.trim().match(/^\/\/ #(ifdef|ifndef) (.+)$/)
    if(marker){
      const test=marker[2].split('&&').every(key=>enabled[key.trim()]===true)
      branches.push(branches.at(-1)&&(marker[1]==='ifdef'?test:!test))
      return false
    }
    if(line.trim()==='// #endif'){branches.pop();return false}
    return branches.at(-1)
  }).join('\n')+'\nexport {toggle,square}; export const keys=[typeof checkboxKeydown === "undefined" ? undefined : checkboxKeydown,typeof checkboxKeyup === "undefined" ? undefined : checkboxKeyup];'
  const {outputText}=ts.transpileModule(js,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const vue={computed:fn=>({get value(){return fn()}}),ref:value=>({value}),inject:(_,fallback)=>fallback}
  const helpers={preventActionKey:()=>{},activateButtonKey:()=>{}}
  const modules={vue,'../display-settings':{useControlGlass:()=>({value:glass})},'../action-keyboard':helpers}
  const events=[]
  const options={}
  Function('exports','require','defineOptions','defineProps','defineEmits','withDefaults',outputText)(
    options,key=>modules[key],()=>{},
    ()=>({modelValue:false,disabled,...props}),()=>((...args)=>events.push(args)),(p,defaults)=>({...defaults,...p}),
  )
  return {options,events,helpers}
}

test('checkbox material preserves the requested shape and the circular login default',()=>{
  for(const glass of [true,false]){
    for(const [props,square] of [[{},false],[{shape:'circle'},false],[{shape:'square'},true]]){
      const {options}=adaptedCheckbox(true,false,props,glass)
      assert.equal(options.square.value,square)
    }
  }
  assert.match(source,/:data-check-shape="shape"/)
  assert.match(source,/\.mobile-checkbox__circle\.mobile-checkbox__square\s*\{\s*border-radius:\s*30%/)
})

test('UniButton solely owns H5 Vapor keyboard activation; the checkbox does not synthesize a second click',()=>{
  const template=source.split('<!-- #ifndef APP && VUE3-VAPOR -->')[1]
  assert.match(template,/@keydown="checkboxKeydown"\s+@keyup="checkboxKeyup"/)
  assert.doesNotMatch(template,/@keyup="activateButtonKey"/)
  const {options}=adaptedCheckbox(true)
  assert.deepEqual(options.keys,[undefined,undefined])
})

test('known non-Vapor H5 handlers and pointer/assistive click semantics are preserved',()=>{
  const plain=adaptedCheckbox(false)
  assert.deepEqual(plain.options.keys,[plain.helpers.preventActionKey,plain.helpers.activateButtonKey])
  const available=adaptedCheckbox(true)
  available.options.toggle()
  assert.deepEqual(available.events,[['update:modelValue',true]])
  const disabled=adaptedCheckbox(true,true)
  disabled.options.toggle()
  assert.deepEqual(disabled.events,[])
  assert.match(source,/role="checkbox"[\s\S]*?aria-checked="modelValue"[\s\S]*?@click="toggle"/)
})

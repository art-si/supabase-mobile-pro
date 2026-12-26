import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import ts from 'typescript'

const source=readFileSync(new URL('../../packages/mobile-core/src/components/MobileCheckbox.vue',import.meta.url),'utf8')
function adaptedCheckbox(vapor, disabled=false){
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
  }).join('\n')+'\nexport {toggle}; export const keys=[typeof checkboxKeydown === "undefined" ? undefined : checkboxKeydown,typeof checkboxKeyup === "undefined" ? undefined : checkboxKeyup];'
  const {outputText}=ts.transpileModule(js,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const vue={computed:fn=>({get value(){return fn()}}),ref:value=>({value}),inject:(_,fallback)=>fallback}
  const helpers={preventActionKey:()=>{},activateButtonKey:()=>{}}
  const modules={vue,'../display-settings':{useControlGlass:()=>({value:true})},'../action-keyboard':helpers}
  const events=[]
  const options={}
  Function('exports','require','defineOptions','defineProps','defineEmits','withDefaults',outputText)(
    options,key=>modules[key],()=>{},
    ()=>({modelValue:false,disabled}),()=>((...args)=>events.push(args)),p=>p,
  )
  return {options,events,helpers}
}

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

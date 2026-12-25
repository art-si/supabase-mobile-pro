import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

test('a wash mounted while covered rebinds on show, repaints after layout and ignores stale surfaces',()=>{
  const source=readFileSync(new URL('../../packages/mobile-core/src/components/MobileWorkspaceWash.vue',import.meta.url),'utf8')
    .split('<script setup lang="ts">')[1].split('</script>')[0]
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const callbacks=[],timers=new Map(),ticks=[]
  let mounted,show,hide,unmount,change,lights=0,id=0
  const apis={
    vue:{getCurrentInstance:()=>({uid:32}),nextTick:fn=>ticks.push(fn),
      onMounted:fn=>{mounted=fn},onBeforeUnmount:fn=>{unmount=fn},watch:(_,fn)=>{change=fn}},
    '@dcloudio/uni-app':{onPageShow:fn=>{show=fn},onPageHide:fn=>{hide=fn}},
    '../native-glass-tracks':{openTrackCanvas:(_id,_owner,fn)=>callbacks.push(fn)}
  }
  const props={width:360,height:801,accent:'#0f6b5b',dark:false,tabbed:true}
  const ctx={canvas:{width:1080,height:2403},save(){},restore(){},clearRect(){},scale(){},translate(){},
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){lights++}}
  Function('exports','require','defineProps','setTimeout','clearTimeout',outputText)(
    {},name=>apis[name],()=>props,fn=>{timers.set(++id,fn);return id},n=>timers.delete(n))
  mounted()
  ticks.shift()()
  show()
  ticks.shift()()
  assert.equal(callbacks.length,2)
  callbacks[0](ctx)
  assert.equal(lights,0)
  callbacks[1](ctx)
  assert.equal(lights,4)
  assert.equal(timers.size,1)
  for(const fn of timers.values())fn()
  callbacks[2](ctx)
  assert.equal(lights,8)
  props.dark=true
  change()
  hide()
  ticks.shift()()
  assert.equal(timers.size,0)
  assert.equal(callbacks.length,3)
  show()
  ticks.shift()()
  unmount()
  callbacks[3](ctx)
  assert.equal(timers.size,0)
  assert.equal(lights,8)
})

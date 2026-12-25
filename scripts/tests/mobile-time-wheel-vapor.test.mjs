import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'

const wheel=readFileSync(new URL('../../packages/mobile-core/src/components/MobileTimeWheel.vue',import.meta.url),'utf8')
const picker=readFileSync(new URL('../../packages/mobile-core/src/components/MobileTimePicker.vue',import.meta.url),'utf8')

function adapted(source,enabled) {
  const branches=[true]
  const check=x=>x.split('||').some(or=>or.split('&&').every(item=>enabled[item.trim()]===true))
  return source.split('\n').filter(line=>{
    const hit=line.trim().match(/^(?:\/\/|<!--) #(ifdef|ifndef) (.+?)(?: -->)?$/)
    if(hit){
      const yes=check(hit[2])
      branches.push(branches.at(-1)&&(hit[1]==='ifdef'?yes:!yes))
      return false
    }
    if(/^(?:\/\/|<!--) #endif(?: -->)?$/.test(line.trim())){branches.pop();return false}
    return branches.at(-1)
  }).join('\n')
}

function evaluateShowReel(s,glass,motion) {
  const expression=s.match(/const showReel = computed\(\(\) => \{([\s\S]*?)\n\}\)/)?.[1]
  assert.ok(expression)
  return Function('glass','useReel',expression)({value:glass},{value:motion})
}

test('H5 Vapor mounts the already available plain wheel even with glass and regular motion enabled',()=>{
  const target=adapted(wheel,{H5:true,'VUE3-VAPOR':true})
  assert.equal(evaluateShowReel(target,true,true),false)
  assert.equal(evaluateShowReel(target,false,true),false)
  assert.doesNotMatch(target,/VueTimeReel|web-glass-vue/)
  assert.match(target,/MobileWebWheelColumn :options="hours"[\s\S]+MobileWebWheelColumn :options="minutes"/)
})

test('ordinary H5 still chooses Vue Reel when available and uses the plain fallback when required',()=>{
  const target=adapted(wheel,{H5:true})
  assert.match(target,/web-glass-vue[\s\S]+<VueTimeReel/)
  assert.equal(evaluateShowReel(target,true,true),true)
  assert.equal(evaluateShowReel(target,false,true),false)
  assert.equal(evaluateShowReel(target,true,false),false)
  assert.match(target,/MobileWebWheelColumn :options="hours"/)
})

test('native controls and temporary draft confirmation are not changed by the H5 choice',()=>{
  const target=adapted(wheel,{APP:true,'VUE3-VAPOR':true})
  assert.match(target,/<MobileNativeReel :columns="\[hours,minutes\]"/)
  assert.doesNotMatch(target,/<VueTimeReel|<MobileWebWheelColumn/)
  assert.match(picker,/value\.value = .*hours.*minutes/)
  assert.match(picker,/@click="visible = false">取消/)
  assert.match(picker,/MobileTimeWheel v-if="wheelMounted" v-model="selection"/)
})

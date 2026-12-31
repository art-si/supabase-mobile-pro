import {test} from 'node:test'
import assert from 'node:assert/strict'
import { coreSource } from '../mobile-core-source.mjs'

const component = coreSource('components/MobileAction.vue')
const viewer = coreSource('components/MobileImageViewer.vue')

function target(source,enabled) {
  const branches=[true]
  return source.split('\n').filter(line=>{
    const condition=line.trim().match(/^(?:\/\/|<!--) #(ifdef|ifndef) (.+?)(?: -->)?$/)
    if(condition){
      const yes=condition[2].split('&&').every(key=>enabled[key.trim()]===true)
      branches.push(branches.at(-1)&&(condition[1]==='ifdef'?yes:!yes))
      return false
    }
    if(/^(?:\/\/|<!--) #endif(?: -->)?$/.test(line.trim())){branches.pop();return false}
    return branches.at(-1)
  }).join('\n')
}
function binding(platform,opts) {
  const adapted=target(component,platform)
  const script=adapted.slice(adapted.indexOf('let uniOwnsActionKeys = false'),adapted.indexOf('</script>'))
  assert.ok(script.startsWith('let uniOwnsActionKeys'), 'look up the actual adapter block')
  const keydown=()=>{}
  let fired=0
  const keyup=(e,fn)=>fn(e)
  const body=adapted.match(/^function activate\(\) \{[\s\S]*?^\}/m)?.[0]
  assert.ok(body)
  const activate=Function('props','emit',body+'\nreturn activate')(opts,()=>fired++)
  const events=Function('computed','props','preventActionKey','activateActionKey','activate',
    script.replace('(event: KeyboardEvent)','(event)')+'; return {down:buttonKeydown.value,up:buttonKeyup.value};')(
    fn=>({value:fn()}), opts, keydown, keyup,activate)
  return {events,keydown,fired:()=>fired,adapted}
}

test('only opted-in H5 Vapor UniButton owns keyboard activation; normal explicit action bindings stay',()=>{
  const platform={H5:true,'VUE3-VAPOR':true}
  const opted=binding(platform,{nativeButtonKeys:true})
  assert.deepEqual(opted.events,{down:undefined,up:undefined})
  assert.match(opted.adapted,/<button[\s\S]+@click="activate"[\s\S]+@keydown="buttonKeydown"[\s\S]+@keyup="buttonKeyup"/)
  const ordinary=binding(platform,{})
  assert.equal(ordinary.events.down,ordinary.keydown)
  ordinary.events.up({})
  assert.equal(ordinary.fired(),1)
  for(const reason of ['disabled','ariaDisabled','loading']){
    const props={[reason]:true}
    const locked=binding(platform,props)
    locked.events.up({})
    assert.equal(locked.fired(),0,reason)
    props[reason]=false
    locked.events.up({})
    assert.equal(locked.fired(),1,reason)
  }
})

test('ordinary H5, Harmony native view and mini program keep their existing keyboard paths',()=>{
  const web=binding({H5:true},{nativeButtonKeys:true})
  assert.equal(web.events.down,web.keydown)
  web.events.up({})
  assert.equal(web.fired(),1)
  const app=target(component,{APP:true,'VUE3-VAPOR':true})
  assert.match(app,/<view[\s\S]+@keydown="preventActionKey"[\s\S]+@keyup="activateActionKey\(\$event, activate\)"/)
  assert.doesNotMatch(app,/@keydown="buttonKeydown"/)
  const mini=binding({'MP-WEIXIN':true},{nativeButtonKeys:true})
  assert.equal(mini.events.down,mini.keydown)
})

test('only the three verified viewer controls opt in; dialog dismiss and media retry unchanged',()=>{
  const lens=(viewer.match(/<MobileAction\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)||[]).filter(tag=>tag.includes('native-button-keys'))
  assert.equal(lens.length,3)
  assert.match(lens[0],/上一张/)
  assert.match(lens[1],/zoomed = !zoomed/)
  assert.match(lens[2],/下一张/)
  assert.doesNotMatch(lens.join(''),/关闭预览|retry/)
})


import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'

const component = filename=>coreSource('components/'+filename)
const filename='MobileNativeGlassButtons.vue'
const source=component(filename)
const {descriptor,errors}=parse(prepareNativeTemplate(source,filename),{filename})
assert.deepEqual(errors,[])
const program=descriptor.scriptSetup.content+'\nexport { sections, sizes, tint, ink, inverse, colors, wide, compactPoster, openDocs, marks }'
const {outputText}=ts.transpileModule(program,{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
})
function sample(t,example) {
  const scope=vue.effectScope()
  const tokens=vue.ref({'--mobile-glass-track':'#c6c5c9','--mobile-window-width':'393px'})
  const props=vue.reactive({example})
  let unmount,childPalette
  const layers=[],links=[]
  const modules={
    vue:{...vue,inject:()=>tokens,provide(key,value){if(key===modules['../system-insets'].systemInsetsKey)childPalette=value},
      getCurrentInstance:()=>({uid:17}),onMounted(fn){fn()},onBeforeUnmount(fn){unmount=fn}},
    '../system-insets':{systemInsetsKey:Symbol('insets')},
    '../external-links':{openNativeWebsite:async href=>links.push(href)},
    '@dcloudio/uni-app':{onPageHide(){},onResize(){}},
    '../native-glass-cohesion':{pullCohesion:()=>({id:'joins',reset(){},attach(){},dispose(){}})},
    '../native-glass-artwork':{buttonMarks:(corners,dark)=>({corners,dark})},
    '../native-glass-tracks':{
      openTrackCanvas(id,_component,ready){layers.push(id);ready({})},
    },
  }
  const api={}
  scope.run(()=>Function('exports','require','defineProps',outputText)(api,name=>modules[name],()=>props))
  t.after(()=>{unmount();scope.stop()})
  return {...api,layers,tokens,links,props,childPalette}
}

test('all seven button scenes use the documented sizes, materials and link target',async t=>{
  const branches=[...source.matchAll(/example==='glass-button-([a-z]+)'"/g)].map(match=>match[1]).sort()
  assert.deepEqual(branches,['clear','corners','link','props','pull','scrim','tinted'])
  const b=sample(t,'glass-button-props')
  assert.deepEqual(b.sections,['material','tint','size','icon','pull'])
  assert.deepEqual(b.sizes.map(({name,style,font})=>[name,style.height,style.paddingLeft,style.paddingRight,font]),[
    ['sm','32px','16px','16px',13],['md','40px','20px','20px',14],
    ['lg','48px','24px','24px',15],['xl','64px','32px','32px',18],
  ])
  assert.equal(b.wide.value,false)
  assert.equal(b.tint(0).backgroundColor,'rgba(255,255,255,0)')
  assert.equal(b.tint(.75).backgroundColor,'rgba(255,255,255,0.75)')
  assert.equal(b.colors.value[1],'#171717')
  b.tokens.value={'--mobile-glass-track':'#34353b','--mobile-window-width':'640px'}
  assert.equal(b.wide.value,true)
  assert.equal(b.ink.value,'#ffffff')
  assert.equal(b.inverse.value,'#171717')
  assert.equal(b.colors.value[1],'#ffffff')
  assert.equal(b.tint(.75).backgroundColor,'rgba(0,0,0,0.75)')
  assert.equal(b.layers.length,0)
  const link=sample(t,'glass-button-link')
  await link.openDocs()
  assert.deepEqual(link.links,['https://liquidglass.onemorethink.dev/docs'])
  assert.match(source,/:glass-pull="false"[^>]*>[^<]*<text[^>]*>Stays put/)
  assert.match(source,/:glass-tint="0"[^>]*:style="tint\(0\)"/)
  assert.match(source,/\.sample \{[^}]*height:64px;[^}]*justify-content:center; margin:-3px 5px/)
  assert.match(source,/\.disc \{[^}]*width:64px; height:64px;[^}]*top:0; left:8px/)
  assert.match(source,/\.tint \{[^}]*width:80px/)
  assert.match(source,/\.poster \{[^}]*height:384px;[^}]*padding:32px/)
  for (const color of ['#22d3ee','#a855f7','#ec4899','#1d4ed8']) assert.ok(source.includes(color))
  assert.match(source,/\.scrim \{[^}]*background-color:rgba\(0,0,0,\.35\)/)
  assert.match(source,/\.film \{[^}]*background-color:rgba\(0,0,0,\.15\)/)
})

test('only the light Play lens corrects the grid beneath the shared press surface', ()=>{
  const play=source.split("example==='glass-button-clear'")[1].split('</MobileAction>')[0]
  assert.match(play,/:class="\{ 'grid-lens': !dark \}" :style="tint\(0\)"/)
  assert.equal(source.match(/'grid-lens'/g).length,1)
  for(const platform of ['APP-HARMONY','APP-ANDROID']){
    const block=source.split('/* #ifdef '+platform+' */').slice(1)
      .map(part=>part.split('/* #endif */')[0]).find(part=>part.includes('.grid-lens'))
    assert.match(block,/background-image:linear-gradient\(to bottom/)
    // Sample the colour shift through a neutral grid. Both targets shade
    // the top, but only the darker Android backing needs a lift below.
    const shifts=[...block.matchAll(/rgba\(([^)]+)\)/g)].map(([,color])=>{
      const [r,,,alpha]=color.split(',').map(Number)
      assert.ok(alpha>0 && alpha<.5)
      return (r-230)*alpha
    })
    const upper=shifts[1], lower=shifts.at(-2)
    assert.ok(upper<0 && lower>upper)
    assert.equal(lower>0,platform==='APP-ANDROID')
  }
})

test('the scrim keeps its dark lenses local and makes room for a balanced heading', t=>{
  const demo=sample(t,'glass-button-props')
  assert.equal(demo.childPalette.value,demo.tokens.value)
  demo.props.example='glass-button-scrim'
  assert.equal(demo.childPalette.value['--mobile-glass-track'],'#34353b')
  assert.equal(demo.tokens.value['--mobile-glass-track'],'#c6c5c9')
  assert.equal(demo.compactPoster.value,false)
  demo.tokens.value['--mobile-window-width']='320px'
  assert.equal(demo.compactPoster.value,true)
  assert.equal(demo.childPalette.value['--mobile-window-width'],'320px')
  demo.tokens.value['--mobile-glass-track']='#34353b'
  assert.equal(demo.childPalette.value['--mobile-glass-track'],'#34353b')
  demo.props.example='glass-button-corners'
  assert.equal(demo.childPalette.value,demo.tokens.value)
  assert.match(source,/\.aurora \{[^}]*max-width:264px/)
  assert.match(source,/\.poster--compact \{[^}]*padding-left:20px; padding-right:20px/)
  assert.match(source,/glass-material="clear" :glass-tint="\.35" class="button clear trip"/)
  assert.match(source,/glass-material="clear" :glass-tint="\.15" class="button clear film"/)
})

test('rulers switch theme independently from the animated pull connection', t=>{
  assert.equal(source.match(/:native-glass-radius="16"/g).length,2)
  assert.match(component('MobileAction.vue'),/<MobileGlassRim[^>]*:radius="nativeGlassRadius"/)
  assert.match(component('MobileGlassRim.vue'),/class="glass-rim" :style="corner"/)
  for (const corners of [true,false]) {
    const demo=sample(t,corners?'glass-button-corners':'glass-button-pull')
    assert.deepEqual(demo.layers,corners?[]:['joins'])
    assert.deepEqual(demo.marks.value,{corners,dark:false})
    demo.tokens.value['--mobile-glass-track']='#34353b'
    assert.deepEqual(demo.marks.value,{corners,dark:true})
  }
})

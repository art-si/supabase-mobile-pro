import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'

const read = path => coreSource(path)
const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const filename = 'MobileGlassButtonGroup.vue'
const native = prepareNativeTemplate(read('components/'+filename),filename)
const { descriptor, errors } = parse(native,{filename})
assert.deepEqual(errors,[])
function load(source, deps = {}, globals = {}) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  Function('exports','require',...Object.keys(globals),outputText)(api, name => deps[name], ...Object.values(globals))
  return api
}
const model = load(read('vendor/liquid-glass/glass-wave-model.ts'))
function group(t,{harmony=false, nested=false, reduced=false, size='md', width=46} = {}) {
  const flags = { APP:true, VUE3_VAPOR:true, APP_HARMONY:harmony, APP_ANDROID:!harmony, H5:false }
  const script = preprocess(descriptor.scriptSetup.content,flags,{type:'js'})
  const props = vue.reactive({ size, items:[
    { id:'archive', label:'Archive', icon:'box', reveal:true },
    { id:'report', label:'Report', icon:'flag', reveal:true },
  ] })
  const timers = new Map()
  let key=0, now=0, draw, hide, unmount, presses, shadowScale
  const scope=vue.effectScope()
  const api=scope.run(() => load(script+'\nexport { turn, dim, body, wordStyle, itemStyle, labelStyle, separator }',{
    vue:{ ...vue, inject:(name) => name==='mobile-glass-toolbar' ? nested : null,
      getCurrentInstance:()=>({uid:15}), onBeforeUnmount(fn){ unmount=fn } },
    '@dcloudio/uni-app':{ onPageHide(fn){ hide=fn } },
    '../display-settings':{ useControlGlass:()=>vue.ref(true) },
    '../system-insets':{ systemInsetsKey:Symbol('insets') },
    '../native-glass-press':{ useNativeGlassPress(enabled,pull,tinted,scale){ presses=enabled; shadowScale=scale; return { pressStyle:vue.ref() } } },
    '../glass-binding':{ bindGlass:()=>reduced ? 0 : 1 },
    '../native-glass-wave':model,
    '../frame-scheduler':{ createFrameScheduler(render){ return {
      schedule(){ draw=render }, cancel(){ draw=undefined },
    } } }
  },{
    withDefaults:x=>x, defineProps:()=>props, defineEmits(){}, Date:{now:()=>now},
    uni:{ getElementById:()=>({getBoundingClientRect:()=>({width})}) },
    setTimeout(fn,ms){ timers.set(++key,{fn,ms}); return key },clearTimeout(id){ timers.delete(id) }
  }))
  t.after(()=>{ unmount(); scope.stop() })
  return { ...api, props, timers, hide, presses, unmount, shadowScale,
    advance(ms){ now+=ms; const tick=draw; draw=undefined; tick?.(); return !!draw } }
}

test('sized native groups wrap their content and follow the three official box sizes',t=>{
  const expected = [['sm',28,2,12,13,14,6],['md',32,4,14,14,16,8],['lg',40,4,18,15,18,8]]
  for(const harmony of [true,false]) for(const [size,height,inset,pad,font,icon,gap] of expected) {
    const b=group(t,{harmony,size})
    const text={id:'follow', label:'Follow'}
    assert.equal(b.shadowScale(),1)
    assert.equal(b.body.value.padding,inset+'px')
    assert.equal(b.body.value.borderRadius,'999px')
    assert.equal(b.body.value.borderWidth,'1px')
    assert.equal(b.body.value.backdropFilter,'blur(12px)')
    b.props.material='tinted'
    assert.equal(b.body.value.borderWidth,'0px')
    assert.equal(b.body.value.backdropFilter,'none')
    b.props.material='clear'
    assert.equal(b.itemStyle(text).height,height+'px')
    assert.equal(b.itemStyle(text).minWidth,height+'px')
    assert.equal(b.itemStyle(text).paddingLeft,pad+'px')
    assert.equal(b.labelStyle(text).fontSize,font+'px')
    assert.equal(b.dim.value.icon,icon)
    assert.equal(b.labelStyle({...text,icon:'files'}).marginLeft,gap+'px')
    assert.equal(b.separator.value.height,height/2+'px')
    assert.equal(b.itemStyle({...text,icon:'files'}).paddingRight,pad+'px')
    assert.equal(b.itemStyle({...text,static:true}).opacity,.7)
    b.props.vertical=true
    assert.equal(b.shadowScale(),.35)
    assert.equal(b.body.value.borderRadius,(height/2+inset)+'px')
    assert.equal(b.itemStyle({...text,icon:'files'}).paddingLeft,pad+'px')
    assert.equal(b.separator.value.height,'1px')
    assert.equal(b.separator.value.margin,'2px 10px')
    b.props.size=undefined
    assert.equal(b.presses(),false)
  }
  assert.match(descriptor.template.content,/v-else>[\s\S]*?class="glass-buttons"/)
  assert.match(descriptor.styles[0].content,/\.glass-buttons__item \{[^}]*flex:1;[^}]*min-height:46px/)
  const toolbar = read('components/MobileGlassToolbar.vue')
  assert.match(toolbar, /'glass-toolbar--inline':!vertical/)
  assert.match(toolbar, /\.glass-toolbar--inline \{[^}]*flex-shrink:0;[^}]*align-self:center/)
  assert.match(toolbar, /\.glass-toolbar--vertical \{[^}]*align-items:stretch/)
  assert.doesNotMatch(descriptor.styles[0].content,/\.glass-native \{[^}]*margin/)
})

test('the map keeps three 54 × 40 buttons and a 34 × 1 rule in a 64 × 135 clear group',t=>{
  for(const harmony of [true,false]) {
    const b=group(t,{harmony,size:'lg'})
    b.props.vertical=true
    b.props.material='clear'
    const item=b.itemStyle({id:'in',label:'Zoom in',icon:'add'})
    const outer=parseFloat(b.body.value.padding)+parseFloat(b.body.value.borderWidth)
    const width=Math.max(parseFloat(item.minWidth),b.dim.value.icon+parseFloat(item.paddingLeft)+parseFloat(item.paddingRight))
    const [top,side]=b.separator.value.margin.split(' ').map(parseFloat)
    const height=parseFloat(item.height)
    const thickness=parseFloat(b.separator.value.height)
    assert.deepEqual([width,height,width-2*side,thickness],[54,40,34,1])
    assert.deepEqual([width+2*outer,height*3+2*outer+2*top+thickness],[64,135])
  }
  const map = read('components/MobileGlassMapDemo.vue')
  const web = read('components/WebGlassReactDemo.vue')
  assert.match(map,/class="kit-map" data-glass-scene=""[\s\S]*?class="kit-map-decor" data-glass-decor="" aria-hidden="true"/)
  assert.match(map,/<MobileGlassButtonGroup label="Map" size="lg" material="clear" vertical/)
  assert.match(map,/\.kit-street \{[^}]*right:64px; width:20px/)
  assert.match(map,/\.kit-water \{[^}]*width:224px; height:112px/)
  for(const source of [web,read('components/MobileNativeGlassDemo.vue')]) {
    assert.match(source,/<MobileGlassMapDemo v-else-if="example==='glass-button-group-vertical'" v-model="zoomLevel"/)
  }
  assert.doesNotMatch(web,/\.kit-map [^{]*\.glass-buttons__item/)
  assert.match(read('components/'+filename),/\.glass-buttons--lit\.glass-buttons--sized:not\(\.glass-buttons--vertical\) \{ border-radius:999px; \}/)
})

test('a grouped icon keeps its inset unless it has a collapsed label',t=>{
  for (const harmony of [true,false]) {
    const b=group(t,{harmony,nested:true})
    const back={id:'back',label:'Back',icon:'back'}
    const itemWidth = item => {
      const css = b.itemStyle(item)
      return Math.max(parseFloat(css.minWidth),b.dim.value.icon+parseFloat(css.paddingLeft)+parseFloat(css.paddingRight))
    }
    assert.equal(itemWidth(back),44)
    assert.equal(itemWidth({...back,reveal:true}),32)
    assert.equal(itemWidth({...back,compactIcon:true}),32)
    assert.equal(b.itemStyle({...back,showLabel:true,compactIcon:true}).paddingLeft,'14px')
  }
  const menu=read('components/MobileGlassMenu.vue')
  assert.match(menu,/\.glass-menu--grouped \{[^}]*width:54px; height:42px;/)
  assert.match(menu,/\.glass-menu__trigger--grouped \{[^}]*width:44px;[^}]*height:32px;/)
})

test('a word expands for 320 ms and each finger release schedules a separate 1200 ms hold',t=>{
  const b=group(t,{nested:true})
  const [a,c]=b.props.items
  assert.equal(b.itemStyle(a).paddingLeft,'0px')
  b.turn(a,true)
  assert.equal(b.advance(160),true)
  assert.ok(Math.abs(parseFloat(b.wordStyle(a).width)-27)<.01)
  assert.ok(Math.abs(parseFloat(b.itemStyle(a).paddingRight)-7)<.01)
  b.advance(160)
  assert.deepEqual(b.wordStyle(a),{width:'54px',opacity:1})
  b.turn(a,false,true)
  b.turn(c,true)
  b.turn(c,false,true)
  assert.deepEqual([...b.timers.values()].map(timer=>timer.ms),[1200,1200])
  b.turn(a,true)
  assert.equal(b.timers.size,1)
  b.advance(320)
  Array.from(b.timers.values())[0].fn()
  assert.equal(b.advance(320),false)
  assert.equal(b.wordStyle(c).opacity,0)
  assert.equal(b.wordStyle(a).opacity,1)
  b.turn(a,false,true)
  b.hide()
  assert.equal(b.timers.size,0)
  assert.equal(b.wordStyle(a).width,'0px')
})

test('reduced motion keeps the reading time, disabled and persistent labels never schedule a reveal',t=>{
  const b=group(t,{reduced:true,harmony:true})
  const a=b.props.items[0]
  b.turn(a,true)
  assert.equal(b.wordStyle(a).opacity,1)
  b.turn(a,false,true)
  assert.equal(b.timers.size,1)
  Array.from(b.timers.values())[0].fn()
  assert.equal(b.wordStyle(a).opacity,0)
  for (const extra of [{disabled:true},{showLabel:true},{static:true}]) {
    b.turn({...a,...extra},true)
    b.turn({...a,...extra},false,true)
    assert.equal(b.timers.size,0)
  }
  assert.equal(b.itemStyle({...a,disabled:true}).opacity,.4)
  assert.equal(b.wordStyle(a).width,'0px')
})

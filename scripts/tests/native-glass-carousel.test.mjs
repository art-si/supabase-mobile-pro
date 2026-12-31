import { coreSource } from '../mobile-core-source.mjs'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { glassScript } from './glass-platform.mjs'

const read = path => coreSource(path)
function load(source, dependencies = {}, env = {}) {
  const compilerOptions = { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  const { outputText } = ts.transpileModule(source,{ compilerOptions })
  const api = {}
  Function('exports','require',...Object.keys(env),outputText)(api,name=>dependencies[name],...Object.values(env))
  return api
}
const layout = load(read('glass-carousel-layout.ts'))
const optics = load(read('native-carousel-edge.ts'))
const glyphs = load(read('native-glass-glyph.ts'))
const component = read('components/MobileGlassCarousel.vue').split('<script setup lang="ts">')[1].split('</script>')[0]
const close = (a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b)

test('a square stays square across carousel widths, while a column subtracts its rails and caption', () => {
  for (const width of [280,335,340,353,374,392,516]) {
    const row = layout.nativeCarouselFrame(width,512,false,7,true,44.1)
    close(row.pictureHeight, Math.min(width*.72,308))
    close(row.pictureWidth,row.pictureHeight)
    close(row.windowHeight,row.pictureHeight+44.1)
    close(row.stride,row.pictureWidth+16)
    const col = layout.nativeCarouselFrame(width,512,true,7,true,44.1)
    close(col.windowWidth,width-2*((width<=340 ? 32 : 48)+16))
    close(col.pictureWidth,col.windowWidth)
    close(col.pictureHeight,Math.min(307.2,width-52)-44.1)
    close(col.stride,col.pictureHeight+44.1+16)
  }
  assert.equal(layout.nativeCarouselFrame(353,154,false,4,false).windowHeight,154)
  assert.equal(layout.nativeCarouselFrame(353,512,true,1,false).inset,0)
})

test('fruit edge projection stays outside the centre slide and paints spans on both axes', () => {
  const palette = ['#F6EDDC','#EADCC2','#FBF7EC']
  for (const vertical of [false,true]) {
    const frame = layout.nativeCarouselFrame(353,512,vertical,7,true,44.1)
    for (const end of [false,true]) {
      const edge = optics.carouselEdge(frame,vertical,end)
      const { width,height,depth,along,length } = edge
      assert.equal(depth,Math.round(.6*Math.floor((along-length)/2)))
      assert.ok(depth < (along-length)/2)
      const paints = new Set()
      const ctx = { canvas:{ width:width*3,height:height*3 }, fillRect(x,y,w,h) {
        assert.ok(x>=0 && y>=0 && w>0 && h>0 && x+w<=width*3 && y+h<=height*3)
        paints.add(this.fillStyle)
      }}
      optics.paintCarouselEdge(ctx,frame,edge,[palette,palette,palette],[],'#f1f1f3',1)
      assert.ok(paints.size > 0)
      for (const colour of paints) assert.match(colour,/^#[a-f0-9]{6}$/)
    }
  }
  const tiny = layout.nativeCarouselFrame(140,10,true,1,false,44)
  assert.equal(optics.carouselEdge(tiny,true,true),undefined)
})

test('swipe and snap positions paint the moving fruit and clear the unused end on both axes', () => {
  const palette = ['#F6EDDC','#EADCC2','#FBF7EC']
  for (const vertical of [false,true]) {
    const frame = layout.nativeCarouselFrame(353,512,vertical,7,true,44.1)
    const root = {left:16,top:48,width:353}
    const face = {left:root.left+root.width/2-50,top:root.top+frame.windowHeight/2-50,width:100,height:100}
    face[vertical?'top':'left']-=frame.stride/2
    const page = optics.carouselPage(frame,vertical,1,root,face)
    close(page,1.5)
    assert.equal(optics.carouselPage(frame,vertical,1,root,{...face,height:0}),undefined)
    for (const end of [false,true]) {
      const edge = optics.carouselEdge(frame,vertical,end)
      const paint = value=>{
        const colours = new Set()
        const ctx = {canvas:edge,fillRect(){colours.add(this.fillStyle)}}
        optics.paintCarouselEdge(ctx,frame,edge,[palette,palette,palette],[],'#f1f1f3',value)
        return colours
      }
      assert.equal(paint(end?2:0).size,0)
      assert.ok(paint(page).size>0)
      assert.notDeepEqual(paint(page),paint(1))
    }
  }
})

function mount(t, platform, vertical) {
  const props = vue.reactive({ items:Array.from({length:7},(_,i)=>({id:String(i)})), interval:3000,
    height:512, vertical, loop:false, bend:true, captionHeight:44.1 })
  const scope = vue.effectScope()
  const page = {}
  const current = vue.ref(1)
  const source = glassScript(component,platform) +
    '\nexport { playing,rotating,autoplay,contact,faceStyle,changed,tapSlide,select,barStyle,finishSlide,moving,nativePager,controls,nativePagerKey }'
  const api = scope.run(()=>load(source,{
    vue:{ ...vue, inject:()=>vue.ref({}), getCurrentInstance:()=>({uid:7,proxy:{}}), onMounted:fn=>fn() },
    '@dcloudio/uni-app':{ onPageShow:fn=>{page.show=fn}, onPageHide:fn=>{page.hide=fn} },
    '../glass-binding':{bindGlass:()=>1}, '../glass-carousel-layout':layout, '../system-insets':{},
    '../native-glass-glyph':glyphs,
    '../display-settings':{useControlGlass:()=>vue.ref(true)},
  },{
    defineModel:()=>current,defineProps:()=>props,withDefaults:value=>value,
    uni:{ getElementById:()=>({getBoundingClientRect:()=>({width:353})}), createIntersectionObserver:()=>({
      relativeToViewport(){return this}, observe(id,fn){page.visible=value=>fn({intersectionRatio:value})}, disconnect(){},
    }) },
  }))
  t.after(()=>scope.stop())
  const finger = (phase,axis=0)=>api.contact({touches:phase==='end' || phase==='cancel' ? [] :
    [{clientX:vertical ? 0 : axis,clientY:vertical ? axis : 0}]},phase)
  return { ...api,current,props,scope,finger,page }
}

for (const platform of ['APP_ANDROID','APP_HARMONY']) {
  for (const vertical of [false,true]) {
    const name = platform+(vertical?' column':' row')
    test(name+' keeps the same playback remainder across holds, page changes and off-screen pauses', async t=>{
      t.mock.timers.enable({apis:['setTimeout','Date'],now:0})
      const s = mount(t,platform,vertical)
      s.current.value = 6
      s.playing.value = true
      await vue.nextTick()
      assert.equal(s.autoplay.value,false)
      assert.equal(s.rotating.value,true)
      const pause = Buffer.from(s.controls.value.pause.split(',')[1],'base64').toString()
      assert.match(pause,/path d="M4 7C4/)
      t.mock.timers.tick(960)
      const axis = vertical ? 'height' : 'width'
      close(parseFloat(s.barStyle.value[axis]),7.68)
      for (const [stop,resume] of [[()=>s.finger('start'),()=>s.finger('end')],[s.page.hide,s.page.show],
        [()=>s.page.visible(0),()=>s.page.visible(1)]]) {
        stop()
        await vue.nextTick()
        t.mock.timers.tick(4200)
        assert.equal(s.current.value,6)
        close(parseFloat(s.barStyle.value[axis]),7.68)
        resume()
        await vue.nextTick()
      }
      t.mock.timers.tick(2039)
      assert.equal(s.current.value,6)
      t.mock.timers.tick(1)
      assert.equal(s.current.value,0)
      await vue.nextTick()
      s.scope.stop()
      t.mock.timers.tick(5000)
      assert.equal(s.current.value,0)
    })
    test(name+' interpolates neighbours, ignores a drag click and stops after manual navigation', async t=>{
      t.mock.timers.enable({apis:['setTimeout','Date'],now:0})
      const s = mount(t,platform,vertical)
      s.playing.value = true
      await vue.nextTick()
      s.finger('start')
      s.finger('move',-s.nativePager.value.geometry.stride/2)
      assert.equal(s.moving.value,true)
      close(s.faceStyle(1).opacity,.75)
      close(s.faceStyle(2).opacity,.75)
      s.finger('cancel')
      s.tapSlide(2)
      assert.equal(s.current.value,1)
      s.finishSlide({detail:{current:1}})
      assert.equal(s.moving.value,false)
      s.finger('start')
      s.finger('move',-120)
      s.finger('end')
      s.changed({detail:{current:2}})
      assert.equal(s.rotating.value,false)
      s.tapSlide(1)
      assert.equal(s.current.value,2)
      s.finger('start')
      s.finger('end')
      s.tapSlide(1)
      assert.equal(s.current.value,1)
      s.nativePagerKey({key:vertical ? 'ArrowUp' : 'ArrowLeft'})
      assert.equal(s.current.value,0)
      s.nativePagerKey({key:'End'})
      assert.equal(s.current.value,6)
      s.nativePagerKey({key:vertical ? 'ArrowDown' : 'ArrowRight'})
      assert.equal(s.current.value,6)
      s.nativePagerKey({key:'Home'})
      assert.equal(s.current.value,0)
      s.props.loop = true
      s.select(-1)
      assert.equal(s.current.value,6)
    })
  }
}

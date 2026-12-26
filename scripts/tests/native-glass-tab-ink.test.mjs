import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function load(name) {
  const source=readFileSync(new URL('../../packages/mobile-core/src/'+name+'.ts',import.meta.url),'utf8')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const api={}
  Function('exports','require',outputText)(api,load)
  return api
}
const {tabInkLayer}=load('native-glass-tab-ink')
const {glassGlyphs}=load('glass-glyphs')
const {paintTrackLens}=load('glass-track-raster')
const {glassTokens}=load('vendor/liquid-glass/controls/glass/tokens')
const item={label:'运输',size:14,sizeToken:'--mobile-type-name',x:70,y:24,width:30}

function host(){
  const calls=[]
  const check=(...values)=>{assert.ok(values.every(v=>typeof v==='boolean'||Number.isFinite(v)))}
  const ctx={
    canvas:{width:188,height:115},beginPath(){},stroke(){},closePath(){},arc:check,lineTo:check,moveTo:check,bezierCurveTo:check,
    measureText:()=>({width:28}),fillText:(...args)=>calls.push(args),
    clearRect(){},getImageData(x,y,w,h){
      const data=new Uint8ClampedArray(w*h*4)
      data[3]=128
      return {data}
    },
  }
  return {calls,ctx}
}

test('all registered icon paths can be used in a refracting tab, including half-circle pairs',()=>{
  const {ctx}=host()
  const layer=tabInkLayer()
  for(const glyph of Object.keys(glassGlyphs)){
    layer.layout([{...item,glyph,icon:'fallback'}])
    assert.equal(layer.read(ctx,1,18)?.[0],128,glyph)
  }
})

test('ink uses label bounds, works without font bounds and redraws on size or content changes',()=>{
  const {ctx,calls}=host()
  const layer=tabInkLayer()
  layer.layout([item])
  const mask=layer.read(ctx,1,18)
  assert.ok(mask && mask.length===188*115)
  assert.equal(layer.read(ctx,1,18),mask)
  assert.deepEqual(calls,[['运输',71,46.9]])
  ctx.canvas.width*=2
  ctx.canvas.height*=2
  assert.notEqual(layer.read(ctx,2,18),mask)
  assert.deepEqual(calls[1],['运输',142,93.8])
  layer.layout([{...item,label:'车辆'}])
  layer.read(ctx,2,18)
  assert.equal(calls[2][0],'车辆')
  layer.layout([])
  assert.equal(layer.read(ctx,2,18),undefined)
})

test('the refracted reading label uses the same weight and scaled size as the native text',()=>{
  const {ctx}=host()
  const layer=tabInkLayer()
  for(const weight of ['500','600']){
    layer.layout([{...item,size:19.5,weight}])
    layer.read(ctx,2,18)
    assert.ok(ctx.font.startsWith(weight+' 39px '))
  }
})

test('Harmony measures and paints each refracted label with its own weight and the default fallback',()=>{
  const {paintVectorLens}=load('native-glass-vector')
  const {ctx}=host()
  const measured=[], painted=[]
  Object.assign(ctx,{
    save(){},restore(){},fill(){},fillRect(){},clip(){},translate(){},scale(){},
    createLinearGradient(){return {addColorStop(){}}},
    measureText(label){measured.push([label,this.font]);return {width:28}},
    fillText(label){painted.push([label,this.font])}
  })
  const lens={x:86,y:42,hx:80,hy:22,radius:999,stretchX:1,stretchY:1,
    bevel:17,refract:8,mag:.12,disp:.12,frost:0,inner:.1,topRefl:.3,rim:.55,
    shadowOpacity:.12,shadowSoftness:20,shadowOffset:12}
  const items=[{...item,x:31,weight:'600'}, {...item,label:'车辆',weight:'500'}, {...item,x:109,label:'默认'}]
  const expected=[['运输','600 14px sans-serif'],['车辆','500 14px sans-serif'],['默认','600 14px sans-serif']]
  assert.equal(paintVectorLens(ctx,lens,2,false,{strength:0},2,{items,top:18}),true)
  assert.deepEqual(measured,expected)
  assert.deepEqual(painted,expected)
})

test('unsupported text or icon capabilities cannot leave partial ink over native labels',()=>{
  const layer=tabInkLayer()
  for(const mode of ['missing','blank','unknown']){
    const {ctx}=host()
    let cleared=0
    ctx.clearRect=()=>cleared++
    if(mode==='missing')delete ctx.fillText
    if(mode==='blank')ctx.getImageData=()=>({data:new Uint8ClampedArray(188*115*4)})
    layer.layout([item,mode==='unknown'?{...item,icon:'missing'}:item])
    assert.equal(layer.read(ctx,1,18),undefined)
    assert.equal(cleared,1)
  }
})

test('only the lens samples labels, landing restores a sharp foreground, both themes keep their ink',()=>{
  const canvas={width:80,height:80}
  const mask=new Uint8Array(6400)
  mask.fill(255)
  function render(dark,frost,draw) {
    let result
    const ctx={canvas,clearRect(){},getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:image=>result=image.data}
    const lens={x:40,y:40,hx:20,hy:20,radius:999,stretchX:1,stretchY:1,
      shiftX:0,shadowSoftness:20,shadowOffset:0,shadowOpacity:0,bevel:14,refract:8,mag:.12,disp:.12,
      blurCenter:1,blurEdge:2,frost,frostCenter:'#888888',frostEdge:'#888888',inner:0,topRefl:0,rim:0,caustic:0}
    paintTrackLens(ctx,lens,1,glassTokens[dark?'dark':'light'],'#888888',
      {x:0,y:0,aim:0,mix:0,span:36,strength:0},true,draw?{mask,value:dark?255:23}:undefined)
    assert.equal(result[3],0)
    return result[4*(40*80+40)]
  }
  for(const dark of [false,true]){
    assert.equal(render(dark,1,true),dark?255:23)
    assert.equal(render(dark,1,false),136)
    assert.ok(Math.abs(render(dark,0,true)-render(dark,0,false))>90)
  }
})

test('label ink uses the actual foreground and refreshes on a theme change',()=>{
  const layer=tabInkLayer()
  const {ctx,calls}=host()
  ctx.measureText=()=>({width:28,fontBoundingBoxAscent:15,fontBoundingBoxDescent:4})
  layer.layout([item])
  const light=layer.read(ctx,1,18,false)
  assert.equal(ctx.fillStyle,'#171717')
  assert.deepEqual(calls[0],['运输',71,47])
  const dark=layer.read(ctx,1,18,true)
  assert.notEqual(light,dark)
  assert.equal(ctx.fillStyle,'#fff')
  assert.equal(dark,layer.read(ctx,1,18,true))
  assert.equal(calls.length,2)
  ctx.measureText=()=>({width:32})
  layer.layout([item])
  layer.read(ctx,1,18,true)
  assert.equal(calls[2][3],30)
})

test('local reflections cover only the track, invert in dark mode and release on relayout',()=>{
  const {ctx}=host()
  const layer=tabInkLayer()
  layer.layout([item])
  layer.read(ctx,1,18,false,52)
  const light=layer.surround
  assert.ok(light.reach>=24 && light.reach<=96)
  assert.ok(light.sample(90,34)<0)
  assert.equal(light.sample(-100,34),0)
  layer.read(ctx,1,18,false,52)
  assert.equal(layer.surround,light)
  layer.read(ctx,1,18,true,52)
  assert.ok(layer.surround.sample(90,34)>0)
  layer.layout([])
  assert.equal(layer.surround,undefined)
})

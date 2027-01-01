import { coreSource } from '../mobile-core-source.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'

function load(name,harmony) {
  const raw=coreSource(name+'.ts')
  const code=raw.replace(/\/\/ #(ifdef|ifndef) APP-HARMONY(?: \|\| APP-ANDROID)?([\s\S]*?)\/\/ #endif/g,
    (_,kind,body)=>harmony===(kind==='ifdef')?body:'')
  const {outputText}=ts.transpileModule(code,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }})
  const api={}
  Function('exports','require',outputText)(api,key=>load(key,harmony))
  return api
}

// Capture the image actually sent to the host, with the same local coordinates
// as getImageData. Do not use CSS geometry of the hidden fallback thumb.
function surface(unit,w=257,h=240) {
  const width=Math.round(w*unit),height=Math.round(h*unit)
  const bytes=new Uint8ClampedArray(4*width*height)
  const fills=[]
  let reads=0
  const ctx={
    canvas:{width,height},globalAlpha:1,
    clearRect(){bytes.fill(0)},
    beginPath(){},roundRect(){},arc(){},closePath(){},
    fill(){fills.push([this.fillStyle,this.globalAlpha])},
    getImageData(x,y,w,h){
      assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height)
      reads++
      return {width:w,height:h,data:new Uint8ClampedArray(4*w*h)}
    },
    putImageData({width:w,height:h,data},x,y){
      for(let j=0;j<h;j++)bytes.set(data.subarray(4*j*w,4*(j+1)*w),4*((y+j)*width+x))
    },
  }
  return {ctx,fills,reads:()=>reads,at(x,y){
    const start=4*(Math.floor(x)+Math.floor(y)*width)
    return [...bytes.subarray(start,start+4)]
  }}
}
test('Harmony accepts logical truncation on either axis but rejects stale surfaces',()=>{
  const {beginTrack}=load('native-glass-tracks',true)
  const ctx={canvas:{width:357,height:336},clearRect(){}}
  assert.equal(beginTrack(ctx,257,240,28/60),3*28/60)
  ctx.canvas={width:117,height:171}
  assert.equal(beginTrack(ctx,180,260,.22),3*.22)
  ctx.canvas={width:357,height:240}
  assert.equal(beginTrack(ctx,257,240,28/60),0)
  ctx.canvas={width:0,height:0}
  assert.equal(beginTrack(ctx,257,240,28/60),0)
})

test('Harmony draws the entire rail even with a throwing roundRect stub',()=>{
  const {trackRect}=load('glass-track-optics',true)
  const path=[]
  trackRect({
    beginPath(){path.push('start')},
    roundRect(){throw Error('Not implemented')},
    arc(x,y,r){path.push([x,y,r])},
    closePath(){path.push('end')},
  },16,19,329,52,24)
  assert.deepEqual(path,['start',[40,43,24],[321,43,24],[321,47,24],[40,47,24],'end'])
})

test('H5 checkbox paints the requested corner radius through the shared 4.0.5 layer callback',()=>{
  const {drawCheck}=load('glass-track-optics',false)
  const {glassTokens}=load('vendor/liquid-glass/controls/glass/tokens',false)
  const radii=[]
  const ctx={beginPath(){},roundRect(x,y,w,h,r){radii.push(r)},save(){},restore(){},fill(){},
    moveTo(){},lineTo(){},stroke(){}}
  let brush
  const paint=(painter,values)=>{
    brush ??= painter
    assert.equal(painter,brush,'the renderer keys its painted layer by the stable drawing function')
    const bounds=painter(ctx,values)
    assert.deepEqual(bounds,[8.8,8.8,30.8,30.8])
  }
  for(const tokens of Object.values(glassTokens)){
    for(const square of [true,false]){
      for(const p of [0,.5,1]){
        // Only the callback gets the drawing context. The WebGL runtime can
        // skip the callback when the fill is steady and only the lens moves.
        const lens=drawCheck(null,.22,p,1-p,square,tokens,'#ff2d55','#fff',paint)
        assert.equal(radii.pop(),(square?30:50)*.22)
        assert.ok(Math.abs(lens.radius/(2*lens.hy)-(square?.3:.5))<1e-9)
        assert.equal(ctx.fillStyle,p?'#ff2d55':tokens.well)
      }
    }
  }
})
for(const density of [1,2]){
  const {paintSwitch,paintCheck,trackLight}=load('native-glass-tracks',density===2)
  test('native checkbox well and lens agree for both shapes, themes and press states at '+density+'x',()=>{
    const {ctx}=surface(.22*density,180,260)
    const light=trackLight()
    let lens,radius
    light.record=value=>{lens=value}
    Object.assign(ctx,{roundRect(x,y,w,h,r){radius=r},arc(x,y,r){radius=r},
      save(){},restore(){},moveTo(){},lineTo(){},stroke(){}})
    for(const square of [true,false])for(const dark of [true,false])for(const progress of [0,1]){
      const theme={'--mobile-glass-track':dark?'#34353b':'#c6c5c9'}
      assert.ok(paintCheck(ctx,.22,progress,1-progress,square,'#34c759',theme,light))
      const ratio=square?.3:.5
      assert.ok(Math.abs(radius/(22*density)-ratio)<1e-9)
      assert.ok(Math.abs(lens.radius/(2*lens.hy)-ratio)<1e-9)
    }
  })
  test('glass checkbox keeps the theme stroke through press and release at '+density+'x',()=>{
    const unit=.22
    const {ctx}=surface(unit*density,180,260)
    const strokes=[]
    Object.assign(ctx,{save(){},restore(){},moveTo(){},lineTo(){},stroke(){strokes.push(this.strokeStyle)}})
    const palette={'--mobile-glass-track':'#34353b','--mobile-workspace-accent':'#72c6ba','--mobile-workspace-on-accent':'#10221b'}
    for(const progress of [0,.4,1]){
      assert.ok(paintCheck(ctx,unit,progress,1-progress,false,'',palette,trackLight()))
    }
    assert.ok(paintCheck(ctx,unit,1,0,false,'#103075',palette,trackLight()))
    assert.deepEqual(strokes,['#10221b','#10221b','#fff'])
  })
  test('switch rail covers fractional rows and composites both fills at '+density+'x',()=>{
    for(const height of [22,28,36]){
      const unit=height/60,u=density*unit
      const {ctx,at,reads,fills}=surface(u)
      const light=trackLight()
      for(const position of [0,1,.5]){
        assert.ok(paintSwitch(ctx,unit,position,0,1.55,26,'#f90',false,'#fff',light))
        const x=128.5*u,top=50*u,bottom=110*u
        // At the centre of the straight spans the edge covers exactly
        // the fractional part of a row. The second pass is source-over.
        for(const [row,f] of [[Math.floor(top),1-(top-Math.floor(top))],[Math.ceil(bottom)-1,bottom-(Math.ceil(bottom)-1)]]){
          const a=at(x,row)[3]
          const expected=255*(f+(1-f)*position*f)
          assert.ok(Math.abs(a-expected)<1,JSON.stringify({height,position,row,a,expected}))
        }
        assert.equal(at(x,Math.floor(top)-1)[3],0)
        assert.equal(at(x,Math.ceil(bottom))[3],0)
        if(position!==.5){
          assert.deepEqual(at((position?90:167)*u,80*u),position?[255,153,0,255]:[198,197,201,255])
        }
      }
      assert.equal(reads(),3)
      assert.deepEqual(fills,[])
    }
  })
  test('platform colour parsing stays available for translucent accents at '+density+'x',()=>{
    const unit=28/60
    const {ctx,fills}=surface(density*unit)
    for(const color of ['rgba(20, 60, 80, .3)','#1234','#143c5055','tomato']){
      fills.length=0
      assert.ok(paintSwitch(ctx,unit,.4,0,1.55,26,color,true,'#222',trackLight()))
      assert.deepEqual(fills,[['#34353b',1],[color,.4]])
      assert.equal(ctx.globalAlpha,1)
    }
  })
}

// Harmony Vapor throws for roundRect and can spend over a second on
// one pixel-readback frame. Exercise the drawing path at device resolution.
function vectorSurface(unit,w,h) {
  const {ctx}=surface(unit,w,h)
  const gradient={addColorStop(){}}
  const draws=[],transforms=[],tilts=[],lights=[]
  let balance=0
  Object.assign(ctx,{
    save(){balance++},restore(){balance--},rect(){},clip(){},translate(){},scale(x,y){transforms.push([x,y])},
    roundRect(){throw Error('Not implemented')},
    getImageData(){throw Error('pixel readback in animation')},
    putImageData(){throw Error('pixel upload in animation')},
    createLinearGradient:()=>gradient,createRadialGradient:(...args)=>{lights.push(args);return gradient},
    transform(a,b,c){tilts.push(c)},
    measureText:s=>({width:s.length*42}),
    fillText(s){draws.push([s,this.fillStyle])},stroke(){},fillRect(){},moveTo(){},lineTo(){},
  })
  return {ctx,draws,transforms,tilts,lights,balanced:()=>assert.equal(balance,0)}
}

test('hybrid tab lenses fade the black mark over their own track on both native canvases',()=>{
  const shape={x:56,y:26,hx:54,hy:22,unit:.55,strength:.5,glow:0,spread:.3}
  const labels={items:[{x:56,y:26,size:14,width:28,label:'推荐'}],read:()=>null}
  for (const harmony of [false,true]) {
    const {paintTabs,trackLight}=load('native-glass-tracks',harmony)
    const {ctx}=harmony?vectorSurface(3,361,127):surface(1,361,127)
    const fills=[]
    ctx.fill=()=>fills.push([ctx.fillStyle,ctx.globalAlpha])
    for (const dark of [false,true]) {
      const face=dark?{track:'rgba(38,38,38,0.7)',mark:.34}:{track:'rgba(255,255,255,0.7)',mark:.075}
      const palette={'--mobile-glass-track':dark?'#34353b':'#ddd'}
      fills.length=0
      ctx.globalAlpha=1
      assert.equal(paintTabs(ctx,329,52,19,56,shape,palette,trackLight(),labels,face),harmony?'overlay':'underlay')
      assert.deepEqual(fills[0],[face.track,1])
      assert.deepEqual(fills[1],harmony?['#000000',face.mark/2]:['rgba(0,0,0,'+face.mark/2+')',1])
    }
  }
})

test('Harmony draws only intersecting labels, using current theme ink and no bitmap',()=>{
  const {paintTabs,trackLight}=load('native-glass-tracks',true)
  const {tabInkLayer}=load('native-glass-tab-ink',true)
  const {ctx,draws,transforms,tilts,balanced}=vectorSurface(3,361,127)
  const labels=tabInkLayer()
  labels.layout(['推荐','关注','同城'].map((label,i)=>({x:56+108*i,y:26,size:14,width:28,label})))
  const shape={x:56,y:26,hx:58.24,hy:29.7,unit:.55,strength:1,glow:.1,spread:.3}
  const draw=dark=>paintTabs(ctx,329,52,19,56,shape,{'--mobile-glass-track':dark?'#34353b':'#ddd'},trackLight(),labels)
  assert.equal(draw(false),'overlay')
  assert.deepEqual(draws,[['推荐','#171717']])
  assert.ok(transforms.every(([x])=>x>0))
  draws.length=transforms.length=0
  shape.x=110
  assert.equal(draw(true),'overlay')
  assert.deepEqual([...new Set(draws.map(pair=>pair[0]))],['推荐','关注'])
  for (const name of ['推荐','关注']) {
    const colors=new Set(draws.filter(([s])=>s===name).map(([,color])=>color))
    assert.ok(colors.has('#fff'))
    assert.equal(colors.size,3)
  }
  assert.equal(tilts.length,4)
  assert.ok(tilts[0]<0 && tilts[0]===-tilts[1])
  assert.ok(tilts[2]>0 && tilts[2]===-tilts[3])
  // Near both curved ends the lookup reverses, but it must never
  // invert vertically or stretch the ink into tall stripes.
  const ends=transforms.filter(([x])=>x<0)
  assert.equal(ends.length,4)
  assert.ok(ends.every(([,y])=>y>1 && y<1.4))
  labels.layout([])
  assert.equal(draw(false),false)
  balanced()
})

test('Harmony separates the landing flash from an off-centre touch and keeps rest ink sharp',()=>{
  const {paintTabs}=load('native-glass-tracks',true)
  const {tabInkLayer}=load('native-glass-tab-ink',true)
  const {ctx,draws,tilts,lights,balanced}=vectorSurface(3,361,127)
  const labels=tabInkLayer()
  labels.layout([{x:56,y:26,size:14,width:28,label:'推荐'}])
  const shape={x:56,y:26,hx:52,hy:22,unit:.55,strength:.65,glow:.5,spread:.3}
  const light={x:11,y:-6,strength:1,record(){}}
  assert.equal(paintTabs(ctx,329,52,19,56,shape,{},light,labels),'overlay')
  assert.equal(lights.length,2)
  // The choice light is relative to the lens box. Pointer light is in
  // track coordinates and uses the contact offset, not the flash radius.
  assert.deepEqual(lights[0].slice(0,2).map(Math.round),[156,66])
  assert.deepEqual(lights[1].slice(0,2).map(Math.round),[249,117])
  assert.equal(Math.round(lights[1][5]),281)
  draws.length=lights.length=tilts.length=0
  shape.strength=shape.glow=0
  shape.x=100
  assert.equal(paintTabs(ctx,329,52,19,56,shape,{},light,labels),'overlay')
  assert.equal(lights.length,0)
  assert.equal(tilts.length,0)
  assert.ok(draws.length && draws.every(([,color])=>color==='#171717'))
  balanced()
})

test('Harmony slide renders the label and lens through drag and release without reading pixels',()=>{
  const {paintSlide,slidePad,slideHeight}=load('native-slide-paint',true)
  const {slideMotion}=load('glass-slide-model',true)
  const width=328, height=52
  const {ctx,draws,balanced}=vectorSurface(2,width+2*slidePad(height),slideHeight(height))
  ctx.bezierCurveTo=()=>{}
  ctx.measureText=text=>({width:text.length*15})
  const motion=slideMotion()
  for(const [offset,held] of [[0,false],[94,true],[0,false]]){
    const frame=motion.step(1/60,height,width-height,offset,held,false,false,false)
    assert.ok(paintSlide(ctx,width,height,frame,{},'滑动确认回场','',true,.5,0,0,0,0,{}))
    balanced()
  }
  assert.ok(draws.some(([label])=>label==='滑动确认回场'))
})

test('Harmony extends only the selected circular pigment to the moving lens and keeps the check mark centred',()=>{
  const {paintCheck,trackLight}=load('native-glass-tracks',true)
  const accent='#126b5d', palette={'--mobile-workspace-accent':accent}
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b)
  for (const size of [18,20,22]) for (const square of [false,true]) {
    const unit=size/100, u=unit*3.5
    for (const progress of [0,.5,1]) for (const press of [0,.5,1]) {
      const {ctx,balanced}=vectorSurface(u,180,260)
      const rings=[], marks=[]
      Object.assign(ctx,{
        arc(x,y,r,start,end){this.arcGeometry={x,y,r,start,end}},
        moveTo(x,y){this.origin=[x,y]},
        stroke(){
          if(this.strokeStyle===accent) rings.push({...this.arcGeometry,width:this.lineWidth,alpha:this.globalAlpha})
          if(this.strokeStyle==='#fff') marks.push([...this.origin,this.lineWidth])
        }
      })
      assert.ok(paintCheck(ctx,unit,progress,press,square,'var(--mobile-workspace-accent)',palette,trackLight()))
      balanced()
      assert.equal(marks.length,progress ? 1 : 0)
      if (progress) {
        near(marks[0][0],63*u)
        near(marks[0][1],92*u)
        near(marks[0][2],13*u)
      }
      assert.equal(rings.length,!square && progress ? 1 : 0)
      for (const {x,y,r,width,start,end,alpha} of rings) {
        near(x,90*u)
        near(y,90*u)
        near(end-start,2*Math.PI)
        near(r+width/2,(60+10.8*press)*u)
        const inner=r-width/2
        assert.ok(inner<=50*u && inner>=50*u-1-1e-8 && inner>42*u)
        assert.equal(alpha,progress)
      }
    }
  }
})

test('Harmony switch, checkbox and range lens render without roundRect or pixel readback',()=>{
  const {paintSwitch,paintCheck,paintRange,trackLight}=load('native-glass-tracks',true)
  const unit=28/60
  const rail=vectorSurface(unit*3,257,240)
  const check=vectorSurface(.66,180,260)
  for (const p of [0,.5,1]) {
    assert.ok(paintSwitch(rail.ctx,unit,p,p,1.55,26,'#106858',false,'#fff',trackLight()))
    assert.ok(paintCheck(check.ctx,.22,p,p,false,'',{},trackLight()))
  }
  rail.balanced()
  check.balanced()
  const {rangeUnit}=load('glass-slider-model',true)
  const range=vectorSurface(3*rangeUnit,240/rangeUnit+160,300)
  assert.ok(paintRange(range.ctx,240,.5,.8,0,{},trackLight()))
  range.balanced()
})

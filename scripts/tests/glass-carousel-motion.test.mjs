import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const source=readFileSync(new URL('../../packages/mobile-core/src/glass-carousel-motion.ts',import.meta.url),'utf8')
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const api={}
Function('exports',outputText)(api)
const create=()=>api.carouselGlide(5)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' expected '+b)
const gap=(x,v,t)=>(x+(v+5*x)*t)*Math.exp(-5*t)

test('carousel shows the same glide for different swiper velocities, axes and frame rates',()=>{
  for(const width of [270.1875,317]) for(const fps of [30,60,120]) {
    const g=create()
    g.frame(0,[0,width],0,false,false)
    for(let i=0;i<=fps;i++){
      const t=i/fps
      const raw=width*Math.max(0,1-t*3)
      const shift=g.frame(6000+1000*t,[raw-width,raw],1,false,false)
      close(raw+shift,gap(width,0,t))
    }
    for(let i=0;i<30;i++)g.frame(7100+i*100,[-width,0],1,false,false)
    assert.equal(g.active(),false)
  }
})
test('reversal starts at the painted position and retains velocity across a six-slide jump',()=>{
  const g=create()
  const size=270*6
  g.frame(0,[0,size],0,false,false)
  g.frame(1000,[0,size],1,false,false)
  const value=g.frame(1100,[-size,0],1,false,false)
  close(value,gap(size,0,.1))
  const velocity=-25*size*.1*Math.exp(-.5)
  const reverse=g.frame(1200,[0,size],0,false,false)
  close(reverse,gap(value-size,velocity,.1))
})
test('taking over keeps the offset, then the host owns the snap',()=>{
  const g=create()
  g.frame(0,[0,270],0,false,false)
  g.frame(10,[0,270],1,false,false)
  const delta=g.frame(110,[-135,135],1,false,false)
  close(g.frame(130,[-160,110],1,true,false),delta)
  close(g.frame(210,[-60,210],1,true,true),delta)
  close(g.frame(310,[0,270],0,false,true),gap(delta,0,.1))
  g.reset()
  assert.equal(g.frame(500,[0,270],0,false,false),0)
  assert.equal(g.active(),false)
})
test('resizing or changing the number of slides discards stale motion',()=>{
  const g=create()
  g.frame(0,[0,270],0,false,false)
  g.frame(40,[-165,105],1,false,false)
  assert.ok(g.active())
  assert.equal(g.frame(100,[0],0,false,false),0)
  assert.equal(g.active(),false)
  g.reset()
  assert.equal(g.frame(1300,[-317,0],1,false,false),0)
})

test('a command just before vsync waits for the first visible host scroll',()=>{
  for(const lead of [1,16]){
    const g=create()
    g.frame(0,[0,317],0,false,false)
    g.command(1000)
    const first=1000+lead
    const offset=g.frame(first,[-3,314],1,false,false)
    close(offset+314,317)
    const next=g.frame(first+16,[-33,284],1,false,false)
    close(next+284,lead===1?317:gap(317,0,.016))
    close(g.frame(first+32,[-60,257],1,false,false)+257,gap(317,0,lead===1?.016:.032))
  }
})

test('a second click after the previous spring settled between frames starts from rest',()=>{
  const g=create()
  const stride=270.1875
  const places=centre=>Array.from({length:7},(_,i)=>(i-centre)*stride)
  g.frame(0,places(2),2,false,false)
  g.command(1000)
  g.frame(1001,places(2),0,false,false)
  for(let t=1017;t<=3385;t+=16)g.frame(t,places(0),0,false,false)
  assert.equal(g.active(),true,'the last rendered frame was still moving')
  g.command(3400)
  const remaining=places(.03)
  close(g.frame(3401,remaining,6,false,false)+remaining[6],stride*6)
  close(g.frame(3417,places(1),6,false,false)+places(1)[6],stride*6)
})

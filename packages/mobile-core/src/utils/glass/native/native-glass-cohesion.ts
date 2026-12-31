// Local Canvas2D adaptation of engine.ts COHESION, roundRect and melt.
// Copyright (c) 2026 Bilal Abdullah Gürşen. MIT, see vendor/liquid-glass/LICENSE.
import type { NativeGlassPressFrame, NativeGlassPressListener } from '../../../composables/glass/controls/native-glass-press'
import { beginTrack } from './native-glass-tracks'

type Rect = { left:number; top:number; width:number; height:number }
type Body = { x:number; y:number; hx:number; hy:number; rest:number; light:number }
type Point = { x:number; y:number }
const clamp = (v:number) => Math.min(1,Math.max(0,v))
function smooth(a:number,b:number,value:number) {
  const t=clamp((value-a)/(b-a))
  return t*t*(3-2*t)
}

// The two facing ends of neighbouring pills. A vertical pull moves the
// contact normal too. Do not connect the corners of just their layout boxes.
export function contact(a:Body,b:Body) {
  const soft=Math.min(6,Math.max(2,1.2*Math.min(a.rest,b.rest)))
  const gap=Math.max(Math.abs(b.x-a.x)-a.hx-b.hx,Math.abs(b.y-a.y)-a.hy-b.hy)
  if (gap>=soft) return
  const k=soft*(1-smooth(.5,1,gap/soft))
  if (k<=.05) return
  const join=.07*(1-smooth(soft/4,soft/2,gap))
  const r=Math.min(a.hx,a.hy)-.5, s=Math.min(b.hx,b.hy)-.5
  const x=a.x+a.hx-r, y=a.y
  const dx=b.x-b.hx+s-x, dy=b.y-y
  const length=Math.hypot(dx,dy)
  const apart=length-r-s
  if (apart>=k || length<1 || r<=0 || s<=0) return
  return {x,y,ux:dx/length,uy:dy/length,r,s,length,k,join,apart}
}
type Contact = NonNullable<ReturnType<typeof contact>>

// On melt(a,b,k)=0, the two distances are k*t² and k*(1-t)².
// Circle intersections give the exact boundary without a full pixel loop.
// Until the two sides touch, draw only the two separate curved lips.
export function outlines(c:Contact) {
  const {x,y,ux,uy,r,s,length,k,apart}=c
  function segment(from:number,to:number) {
    const upper:Point[]=[], lower:Point[]=[]
    for (let i=0;i<=12;i++) {
      const f=i/12
      const t=from+(to-from)*(to<1 ? 1-(1-f)**2 : from>0 ? f*f : f)
      const a=r+k*t*t, b=s+k*(1-t)*(1-t)
      const along=(length*length+a*a-b*b)/(2*length)
      const across=Math.sqrt(Math.max(0,a*a-along*along))
      const cx=x+ux*along, cy=y+uy*along
      upper.push({x:cx+uy*across,y:cy-ux*across})
      lower.push({x:cx-uy*across,y:cy+ux*across})
    }
    return {upper,lower}
  }
  if (apart<=k/2) return [segment(0,1)]
  const end=.5-Math.sqrt((apart/k-.5)/2)
  return [segment(0,end),segment(1-end,1)]
}

// Cover just the changing contour, feathering it into the live rims.
// In the pull example only the rightmost action has a solid pigment.
function paint(ctx:CanvasRenderingContext2D,c:Contact,scale:number,dark:boolean,tinted:boolean,light:number) {
  const parts=outlines(c)
  const first=parts[0], last=parts[parts.length-1]
  const midway=(a:Point,b:Point)=>({x:(a.x+b.x)*.5*scale,y:(a.y+b.y)*.5*scale})
  const start=midway(first.upper[0],first.lower[0])
  const end=midway(last.upper[12],last.lower[12])
  const gradient=()=>ctx.createLinearGradient(start.x,start.y,end.x,end.y)
  const body=gradient()
  const clear=dark ? [38,39,42] : [245,245,247]
  const solid=dark ? [245,245,247] : [23,23,23]
  for (const t of [0,.2,.5,.8,1]) {
    // Clear meets the neighbour's solid colour at the midpoint, not halfway to it.
    const share=tinted ? clamp(2*clamp(2*t-.5)) : 0
    const glow=c.join*clamp(light)
    const rgb=clear.map((v,i)=>{
      const value=v+(solid[i]-v)*share
      return Math.round(value+(255-value)*glow)
    })
    body.addColorStop(t,'rgba('+rgb.join(',')+','+(t===0||t===1 ? 0 : 1)+')')
  }
  function rim(color:string) {
    const line=gradient()
    line.addColorStop(0,'rgba(255,255,255,0)')
    line.addColorStop(.5,color)
    line.addColorStop(1,'rgba(255,255,255,0)')
    return line
  }
  const high=rim(dark ? 'rgba(255,255,255,.18)' : 'rgba(22,24,32,.23)')
  const low=rim(dark ? 'rgba(255,255,255,.32)' : 'rgba(255,255,255,.76)')
  function trace(points:Point[]) {
    ctx.beginPath()
    ctx.moveTo(points[0].x*scale,points[0].y*scale)
    for (let i=1;i<points.length;i++) ctx.lineTo(points[i].x*scale,points[i].y*scale)
  }
  ctx.lineWidth=scale
  for (const {upper,lower} of parts) {
    trace(upper)
    for (let i=lower.length-1;i>=0;i--) ctx.lineTo(lower[i].x*scale,lower[i].y*scale)
    ctx.closePath()
    ctx.fillStyle=body
    ctx.fill()
    trace(upper)
    ctx.strokeStyle=high
    ctx.stroke()
    trace(lower)
    ctx.strokeStyle=low
    ctx.stroke()
  }
}

// Only the three stationary layout wrappers and this overlay are measured.
// No bridge reads or independent animation clock are needed during a pull.
export function pullCohesion(prefix:string,dark:()=>boolean) {
  const ids=[0,1,2].map(i=>prefix+'-slot-'+i)
  const id=prefix+'-joins'
  let ctx:CanvasRenderingContext2D|undefined
  let scale=0
  let boxes:Body[]=[]
  const frames:(NativeGlassPressFrame|undefined)[]=[]
  let drawn=false
  function erase() {
    if (drawn && ctx) ctx.clearRect(0,0,Math.ceil(384*scale),Math.ceil(112*scale))
    drawn=false
  }
  function reset() {
    frames.length=0
    boxes=[]
    try { erase() } catch { ctx=undefined }
  }
  function measure() {
    if (!ctx) return false
    const host=uni as unknown as {getElementById?:(id:string)=>{getBoundingClientRect:()=>Rect}|null}
    const rect=(name:string)=>host.getElementById?.(name)?.getBoundingClientRect()
    const layer=rect(id)
    if (!layer || !layer.width || !layer.height) return false
    const sx=layer.width/384, sy=layer.height/112
    if (Math.abs(sx-sy)>.025) return false
    const next:Body[]=[]
    for (const slot of ids) {
      const box=rect(slot)
      if (!box || !(box.width>2 && box.height>2)) return false
      const hx=box.width/(2*sx), hy=box.height/(2*sy)
      const x=(box.left-layer.left)/sx+hx, y=(box.top-layer.top)/sy+hy
      if (![x,y,hx,hy].every(Number.isFinite) || (next.length && next[next.length-1].x>=x)) return false
      next.push({x,y,hx,hy,rest:2*hy,light:0})
    }
    scale=beginTrack(ctx,384,112,1)
    boxes=next
    return scale>0
  }
  const follow:NativeGlassPressListener[]=ids.map((_,index)=>(frame,initial)=>{
    const previous=frames[index]
    if (!ctx || (!initial && !previous)) return
    // The press light can continue spreading after both edges have settled.
    // Do not repaint an unchanged contact for the rest of that animation.
    if (!initial && frame && previous && Math.abs(previous.x-frame.x)<.005 && Math.abs(previous.y-frame.y)<.005 &&
      Math.abs(previous.sx-frame.sx)<.00005 && Math.abs(previous.sy-frame.sy)<.00005 &&
      Math.abs(clamp(previous.light)-clamp(frame.light))<.01) return
    try {
      if (initial && !frames.some(Boolean) && !measure()) return
      frames[index]=frame
      erase()
      if (!frames.some(Boolean)) return
      const bodies=boxes.map((box,i)=>{
        const f=frames[i]
        return f ? {x:box.x+f.x,y:box.y+f.y,hx:box.hx*f.sx,hy:box.hy*f.sy,rest:box.rest,light:f.light} : box
      })
      for (let i=0;i<2;i++) {
        const a=bodies[i], b=bodies[i+1]
        const c=contact(a,b)
        if (!c) continue
        drawn=true
        paint(ctx,c,scale,dark(),i===1,Math.max(a.light,b.light))
      }
    } catch { reset() }
  })
  return { id,ids,follow,reset,attach(canvas:CanvasRenderingContext2D) { reset(); ctx=canvas },
    dispose() { reset(); ctx=undefined } }
}

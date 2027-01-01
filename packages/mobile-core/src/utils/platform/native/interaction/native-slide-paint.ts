// GlassSlideToConfirm (eb79ea7), Copyright (c) 2026 Bilal Abdullah Gürşen.
// MIT, see vendor/liquid-glass/LICENSE. Paint only this track and its labels.
import { beginTrack, trackAccent } from '../../../glass/native/native-glass-tracks'
import { paintTrackLens } from '../../../glass/render/glass-track-raster'
// #ifdef APP-HARMONY || APP-ANDROID
import { paintVectorLens } from '../../../glass/native/native-glass-vector'
// #endif
import { clampSlide, type SlideFrame } from '../../../glass/models/glass-slide-model'
import { glassTokens, hexToRgb } from '../../../../vendor/liquid-glass/controls/glass/tokens'

type Context=CanvasRenderingContext2D
type Palette=Record<string,string> | undefined
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
function ease(v:number) {
  const t=clampSlide(v)
  return t*t*(3-2*t)
}
// Include both shadow lobes. The canvas is absolutely positioned without hit testing.
export const slideTop=16
export const slidePad=(h:number)=>Math.round((h-8)*.55+12)
export const slideHeight=(h:number)=>h+slideTop+Math.round((h-8)*1.1+8)

// The two round caps are joined by a membrane. Its waist narrows only
// while the thumb leads the spring which pulls the tail along.
function membrane(ctx:Context,left:number,right:number,r:number,center:number,amp:number,
  reach:number,head=right) {
  const rise=(x:number)=>amp*Math.exp(-(((x-center)/reach)**2))
  const n=Math.max(1,Math.round((right-left)/6))
  const gap=head-right
  const end=gap>.5 ? head : right
  const mid=(head+right)/2, waist=Math.min(.2*gap,.74*r)
  function cap(x:number,side:number) {
    const dy=(r+rise(x))*side
    const k=.55228475
    ctx.bezierCurveTo(x+k*r*side,-dy,x+r*side,-k*dy,x+r*side,0)
    ctx.bezierCurveTo(x+r*side,k*dy,x+k*r*side,dy,x,dy)
  }
  ctx.beginPath()
  ctx.moveTo(left,-r-rise(left))
  for(let i=1;i<=n;i++) {
    const x=left+(right-left)*i/n
    ctx.lineTo(x,-r-rise(x))
  }
  if (gap>.5) ctx.bezierCurveTo(mid,waist-r,mid,waist-r,end,-r-rise(end))
  cap(end,1)
  if (gap>.5) ctx.bezierCurveTo(mid,r-waist,mid,r-waist,right,r+rise(right))
  for(let i=n-1;i>=0;i--) {
    const x=left+(right-left)*i/n
    ctx.lineTo(x,r+rise(x))
  }
  cap(left,-1)
  ctx.closePath()
}

function labelFont(ctx:Context,text:string,size:number,available:number) {
  ctx.font='500 '+size+'px sans-serif'
  try {
    ctx.font='500 '+size+'px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif'
  } catch { /* system sans-serif */ }
  const length=ctx.measureText(text).width
  if (length>available && available>0) ctx.font='500 '+Math.max(11,Math.floor(size*available/length))+'px sans-serif'
  return ctx.measureText(text).width
}
// #ifdef APP-HARMONY || APP-ANDROID
function travelInk(on:string,progress:number) {
  if (progress<=0) return '#171717'
  if (progress>=1) return on
  const rgb=hexToRgb(on.startsWith('#') ? on : '#fff')
  return '#'+rgb.map(v=>Math.round(mix(23,255*v,progress)).toString(16).padStart(2,'0')).join('')
}
// #endif
function paintGlyph(ctx:Context,f:SlideFrame,ink:string,foreground:string,angle:number,stop:boolean) {
  const path=(from:number,to:number)=>mix(from,to,f.mark)
  ctx.lineCap='round'
  ctx.lineJoin='round'
  if (stop) {
    // The 28px stop square and 6px corners live inside a 32px glyph.
    // Use arcs instead of roundRect, which is unavailable on older ArkUI.
    ctx.globalAlpha=1-f.tint
    ctx.fillStyle=ink
    ctx.beginPath()
    ctx.arc(18,6,4.5,-Math.PI/2,0)
    ctx.arc(18,18,4.5,0,Math.PI/2)
    ctx.arc(6,18,4.5,Math.PI/2,Math.PI)
    ctx.arc(6,6,4.5,Math.PI,1.5*Math.PI)
    ctx.closePath()
    ctx.fill()
    if (!f.tint) return
  }
  ctx.lineWidth=2.25
  ctx.beginPath()
  ctx.moveTo(path(9.5,4.5),path(5.5,12.75))
  ctx.lineTo(path(16,10.5),path(12,18.75))
  ctx.lineTo(path(9.5,19.5),path(18.5,5.25))
  ctx.strokeStyle=ink
  if (!stop) {
    ctx.globalAlpha=(1-f.spin)*(1-f.tint)
    ctx.stroke()
  }
  if (f.tint>0) {
    ctx.strokeStyle=foreground
    ctx.globalAlpha=(1-f.spin)*f.tint
    ctx.stroke()
  }
  if (f.spin>0) {
    ctx.lineWidth=2.5
    ctx.strokeStyle='#171717'
    ctx.globalAlpha=f.spin
    ctx.beginPath()
    ctx.arc(12,12,9,angle,angle+Math.PI*1.6)
    ctx.stroke()
  }
}

export type SlideCache={ image?:ImageData }
export function paintSlide(ctx:Context,w:number,h:number,f:SlideFrame,palette:Palette,
  label:string,status:string,fill:boolean,shimmer:number,spinAngle:number,light:number,lightX:number,lightY:number,cache?:SlideCache,
  mark?:'stop'|'send') {
  const pad=slidePad(h), scale=beginTrack(ctx,w+2*pad,slideHeight(h),1)
  if (!scale) return false
  const dark=palette?.['--mobile-glass-track']==='#34353b'
  const colors=glassTokens[dark?'dark':'light']
  const surface=palette?.['--mobile-workspace-surface'] || colors.surface
  const text=dark ? '#fff' : '#171717'
  const stop=mark==='stop'
  const accent=stop ? text : mark==='send' ? '#3291ff' : trackAccent('',palette) || colors.accent
  const on=stop && dark ? '#171717' : mark ? '#fff' : palette?.['--mobile-workspace-on-accent'] || '#fff'
  const r=h/2, d=h-8, unit=d/80, pc=f.lift
  const cx=r+f.at, reach=.675*d, glyph=h===96 ? 32 : 20
  const font=h===96 ? 20 : 15, caption=(w+h)/2+12*f.p
  const opacity=(1-.7*f.p)*(1-ease(3*f.c))
  ctx.save()
  try {
    ctx.scale(scale,scale)
    ctx.translate(pad,slideTop+r)
    ctx.textBaseline='middle'
    ctx.textAlign='center'
    membrane(ctx,f.off-f.lead+r,w+f.stretch-r,r,cx,f.amp,reach)
    // Use the same composed rail on both native vector surfaces.
    // #ifdef APP-HARMONY || APP-ANDROID
    ctx.fillStyle = mark ? (dark ? '#2a2b2c' : '#e3e3e5') : dark ? '#34353b' : '#e8e8eb'
    // #endif
    // #ifndef APP-HARMONY || APP-ANDROID
    ctx.fillStyle=dark ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.06)'
    // #endif
    ctx.globalAlpha=1-f.tint
    ctx.fill()
    const length=labelFont(ctx,label,font,w-h-16)
    if (!(length>0) || length>w-h-4) return false
    if (opacity>0) {
      ctx.globalAlpha=opacity
      ctx.fillStyle=dark ? '#737373' : '#a1a1a1'
      if (shimmer>=0 && typeof ctx.createLinearGradient==='function') {
        const x=caption+(shimmer-.5)*1.5*length
        const half=2*label.length
        const band=ctx.createLinearGradient(x-half,0,x+half,0)
        const dim=dark ? '#737373' : '#a1a1a1'
        band.addColorStop(0,dim)
        band.addColorStop(.5,dark ? '#fff' : '#000')
        band.addColorStop(1,dim)
        ctx.fillStyle=band
      }
      ctx.fillText(label,caption,2)
    }
    if (fill && f.fill>.01) {
      const origin=f.off+f.back+r
      membrane(ctx,origin,origin+f.a,d/2,origin+f.b,.8*f.amp,reach,origin+f.b)
      ctx.globalAlpha=f.fill
      ctx.fillStyle=accent
      ctx.fill()
      ctx.save()
      try {
        ctx.clip()
        ctx.globalAlpha=opacity*f.fill
        ctx.fillStyle=on
        ctx.fillText(label,caption,2)
      } finally {ctx.restore()}
    }
    if (f.c>.5 && status) {
      ctx.globalAlpha=ease(2*f.c-1)
      ctx.fillStyle=text
      ctx.textAlign='right'
      labelFont(ctx,status,font,w-h-12)
      ctx.fillText(status,f.off-12,2)
    }
  } finally {ctx.restore()}
  const rgb=hexToRgb(accent.startsWith('#') ? accent : colors.accent)
  const tint='#'+rgb.map(v=>Math.round(255*mix(1,v,f.tint)).toString(16).padStart(2,'0')).join('')
  // At rest only the text shimmers. Reuse the small thumb region until
  // any gesture, palette, status or layout change invalidates the cache.
  // #ifndef APP-HARMONY || APP-ANDROID
  if (cache?.image) {
    ctx.putImageData(cache.image,0,0)
    return true
  }
  // #endif
  const lens = {
    x:(cx+pad)/unit, y:(r+slideTop)/unit, hx:40*f.grow*f.sx, hy:40*f.grow*f.sy,
    stretchX:1,stretchY:1,radius:999,shiftX:0,bevel:mix(33.6,55.8,pc),
    refract:mix(6,37,pc)*.9*mix(.06,1,pc),mag:.12*pc,disp:.12*pc,
    blurCenter:mix(4,.35,pc),blurEdge:mix(4,2.2,pc),frost:1-pc,
    frostCenter:tint,frostEdge:tint,rim:.55,caustic:.08,inner:.1,topRefl:.3,
    shadowOpacity:.12*mix(.55,1,pc),shadowSoftness:30.6*mix(.6,1,pc),shadowOffset:19.8*mix(.5,1,pc),
  }
  const lighting = {
    x:lightX/unit,y:lightY/unit,span:Math.max(36,.9*d)/unit,
    strength:light*(dark ? .16 : .3),aim:-Math.PI/2,mix:0,
  }
  // #ifdef APP-HARMONY || APP-ANDROID
  // The web hybrid face transmits the fill while the thumb is moving.
  // Keep a light veil on the vector lens and restore its frost on landing.
  if (fill) lens.frost=mix(lens.frost,.2,f.fill*f.ink*(1-f.c))
  // Draw the lens directly. Avoid blocking the native input queue with pixel readback during a drag.
  paintVectorLens(ctx,lens,scale*unit,dark,lighting,scale)
  // #endif
  // #ifndef APP-HARMONY || APP-ANDROID
  paintTrackLens(ctx,lens,scale*unit,colors,surface,lighting,'overlay')
  // #endif
  ctx.save()
  try {
    ctx.scale(scale,scale)
    // Mirror only the caller's flat orange Snooze surface on the held cap.
    // No pixels or labels from the surrounding page are read on native.
    if (stop && pc>0 && f.tint<1) {
      ctx.save()
      ctx.globalAlpha=clampSlide(pc)*(1-f.tint)*.36
      ctx.strokeStyle='#ff6900'
      ctx.lineWidth=2.5
      ctx.translate(cx+pad,r+slideTop)
      ctx.scale(f.sx,f.sy)
      ctx.beginPath()
      ctx.arc(0,0,d*.5*f.grow-2,-Math.PI*.78,-Math.PI*.22)
      ctx.stroke()
      ctx.restore()
    }
    ctx.translate(cx+pad-glyph/2,r+slideTop-glyph/2)
    ctx.scale(glyph/24,glyph/24)
    let ink=pc>.4 ? (fill ? on : text) : '#171717'
    // #ifdef APP-HARMONY || APP-ANDROID
    if (fill) ink=travelInk(on,f.ink)
    // #endif
    paintGlyph(ctx,f,ink,on,spinAngle,stop)
  } finally {ctx.restore()}
  // #ifndef APP-HARMONY || APP-ANDROID
  if (cache) cache.image=ctx.getImageData(0,0,Math.round((pad+h+1)*scale),ctx.canvas.height)
  // #endif
  return true
}

// Native Canvas2D bridge for Switch, RangeSlider, Checkbox and GlassTabs. Only the local track is read back.
// Dimensions and press lighting follow the upstream runtime, with no DOM or WebGL.
import { glassTokens, hexToRgb } from '../../../vendor/liquid-glass/controls/glass/tokens'
// #ifdef APP-HARMONY || APP-ANDROID
import { paintVectorLens } from './native-glass-vector'
// #endif
import { paintTrackLens, type TrackLight, type SwitchRail } from '../render/glass-track-raster'
import type { LensState } from '../../../vendor/liquid-glass/controls/glass/physics'
import type { tabInkLayer } from './native-glass-tab-ink'
import type { tabMotion } from '../models/glass-tab-model'
import { rangeUnit } from '../models/glass-slider-model'
import { switchLens, rangeLens, drawCheck, trackRect } from '../render/glass-track-optics'
import { stepSpring, trackHeight, trackWidth } from '../models/glass-switch-model'

type Context = CanvasRenderingContext2D
export function trackTokens(dark: boolean) {
  return glassTokens[dark ? 'dark' : 'light']
}
// #ifdef APP-ANDROID
// WebGL composites the translucent checkbox well over the lens surface.
// Resolve the two palettes once for Android's opaque shader uniform.
function checkWell(dark:boolean) {
  const { well, surface } = trackTokens(dark)
  const [red, green, blue, alpha] = well.slice(5, -1).split(',').map(Number)
  const [r, g, b] = hexToRgb(surface)
  const channel = (base:number, color:number) => Math.round(255 * base * (1 - alpha) + color * alpha)
  return (channel(r, red) << 16) | (channel(g, green) << 8) | channel(b, blue)
}
export const checkWells = { light:checkWell(false), dark:checkWell(true) }
// #endif
type Surface = { getContext(type:'2d'): Context | null }
type Options = { id:string; component?:unknown; success:(surface:Surface)=>void; fail:()=>void }

export function openTrackCanvas(id:string, component:unknown, ready:(ctx:Context)=>void, pixels=true) {
  // #ifdef MP-WEIXIN
  // WeChat exposes the local canvas node through the owning component.
  // Do not sample the page or the login fields.
  if (!component) return
  uni.createSelectorQuery().in(component as object).select('#' + id).fields({ node:true }, result => {
    try {
      const node = (result as { node?:Surface }).node
      const ctx = node?.getContext('2d')
      if (ctx && (!pixels || typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function')) ready(ctx)
    } catch { /* The accessible view remains visible on hosts without a 2D context. */ }
  }).exec()
  return
  // #endif
  // #ifndef MP-WEIXIN
  const api = uni as unknown as { createCanvasContextAsync?: (options:Options)=>void }
  try {
    // IDs include the component uid. On Android a scoped lookup can ask
    // Vapor for the root of an already detached component during reLaunch.
    // Request the canvas by page-unique id without retaining that proxy.
    api.createCanvasContextAsync?.({ id,
      // #ifndef APP-ANDROID && VUE3-VAPOR
      component,
      // #endif
      fail:()=>{}, success: surface => {
      try {
        const ctx = surface.getContext('2d')
        if (ctx && (!pixels || typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function')) ready(ctx)
      } catch { /* Older hosts keep the view-based switch. */ }
    } })
  } catch { /* A host without a canvas binding still supports gestures. */ }
  // #endif
}

export function trackLight() {
  const glow = { x:0, v:0 }
  let previous:LensState | undefined
  let locked = false
  let x = 0, y = 0
  return {
    x:0, y:0,
    touch(id:string, unit:number, clientX:number, clientY:number) {
      if (locked) return
      const host = uni as unknown as { getElementById?:(id:string)=>{getBoundingClientRect:()=>{left:number;top:number;width:number;height:number}} | null }
      const rect = host.getElementById?.(id)?.getBoundingClientRect()
      if (!rect?.width) {
        this.x = this.y = 0
        locked = true
        return
      }
      x = (clientX - rect.left) / unit
      y = (clientY - rect.top) / unit
    },
    release() { locked = false },
    record(lens:LensState) { previous = lens },
    step(down:boolean, reduced:boolean, dt:number) {
      // Same as runtime.pointerLight. A press can start on the bare track.
      // Lock the highlight to its first point of contact with the moving lens.
      if (down && previous && !locked && Math.abs(x-previous.x)<=previous.hx*previous.stretchX && Math.abs(y-previous.y)<=previous.hy*previous.stretchY) {
        this.x = x-previous.x
        this.y = y-previous.y
        locked = true
      }
      const held = down && locked
      if (reduced) {
        glow.x = Number(held)
        glow.v = 0
        return false
      }
      return stepSpring(glow, Number(held), 2*Math.PI/(held ? .24 : .42), held ? .8 : 1, dt)
    },
    get strength() { return Math.max(0,Math.min(1,glow.x)) }
  }
}

type Light = ReturnType<typeof trackLight>
type Palette = Record<string,string> | undefined

// Canvas fillStyle cannot resolve native CSS custom properties. Always
// resolve the consumer's current palette before painting (including aliases).
export function trackAccent(value:string, palette:Palette) {
  const token = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(value.trim())
  const resolved = token ? palette?.[token[1]] || token[2] || '' : value
  const color = resolved || palette?.['--mobile-workspace-accent'] || ''
  return color.startsWith('var(') ? '' : color
}

// Harmony sizes the backing store from layout. Android uses one sample per
// logical pixel. Allow rounding of fractional dimensions, including 22px caps.
export function beginTrack(ctx:Context, w:number, h:number, unit:number) {
  let u = unit
  // #ifndef APP-HARMONY
  const targetWidth = Math.round(w*unit), targetHeight = Math.round(h*unit)
  if (ctx.canvas.width !== targetWidth) ctx.canvas.width = targetWidth
  if (ctx.canvas.height !== targetHeight) ctx.canvas.height = targetHeight
  if (Math.abs(ctx.canvas.width-w*u)>1 || Math.abs(ctx.canvas.height-h*u)>1.5) return 0
  // #endif
  // #ifdef APP-HARMONY
  // Vapor can floor the element's logical size before converting it to
  // pixels. A 119.93 × 112 switch reports 357 × 336 at 3x. Match both
  // dimensions so an old surface during a resize still gets rejected.
  const {width,height}=ctx.canvas
  if (!(width>0 && height>0)) return 0
  const density=width/(w*unit)
  const snapped=Math.round(density*8)/8
  const fits=(px:number,logical:number)=>Math.abs(snapped*logical-px)<=.51
    || Math.abs(snapped*Math.floor(logical)-px)<=.51
  if (snapped>0 && fits(width,w*unit) && fits(height,h*unit)) u*=snapped
  else {
    u*=density
    if (!(u>0) || Math.abs(height-h*u)>1.5) return 0
  }
  // #endif
  if (!(u>0)) return 0
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  return u
}

function finish(ctx:Context, lens:LensState, unit:number, u:number, dark:boolean, surface:string, light:Light, rail?:SwitchRail) {
  light.record(lens)
  const lighting:TrackLight={
    x:light.x, y:light.y, span:Math.min(180,Math.max(36,1.8*Math.max(lens.hx,lens.hy)*unit))/unit,
    strength:light.strength*(dark ? .16 : .3), aim:-Math.PI/2, mix:0,
  }
  const tokens = trackTokens(dark)
  // #ifdef APP-HARMONY || APP-ANDROID
  if (typeof ctx.clip==='function') {
    return paintVectorLens(ctx,lens,u,dark,lighting,u/unit,undefined,rail && {...rail,track:tokens.track})
  }
  // #endif
  paintTrackLens(ctx,lens,u,tokens,surface,lighting,false,undefined,rail)
  return true
}

export function paintSwitch(ctx:Context, unit:number, position:number, press:number, scale:number,
  refraction:number, accent:string, dark:boolean, surface:string, light:Light) {
  const u = beginTrack(ctx,257,240,unit)
  if (!u) return false
  const tokens = trackTokens(dark)
  const color=accent || tokens.accent
  const lens=switchLens(position,press,scale,refraction)
  const opacity=Math.min(1,Math.max(0,position))
  const x=60*u, y=50*u, width=trackWidth*u, height=trackHeight*u
  // #ifdef APP-HARMONY || APP-ANDROID
  if (typeof ctx.clip==='function') {
    return finish(ctx,lens,unit,u,dark,surface,light,{x,y,width,height,accent:color,opacity})
  }
  // #endif
  if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color)) {
    return finish(ctx,lens,unit,u,dark,surface,light,{x,y,width,height,accent:color,opacity})
  }
  // Keep platform colour parsing for named, translucent and functional CSS colours.
  trackRect(ctx,x,y,width,height,height/2)
  ctx.fillStyle = tokens.track
  ctx.fill()
  ctx.globalAlpha = opacity
  ctx.fillStyle = color
  ctx.fill()
  ctx.globalAlpha = 1
  return finish(ctx,lens,unit,u,dark,surface,light)
}

export function paintRange(ctx:Context, width:number, fraction:number, press:number, stretch:number,
  palette:Palette, light:Light) {
  const length = width / rangeUnit
  const u = beginTrack(ctx,length+160,300,rangeUnit)
  if (!u) return false
  const dark = palette?.['--mobile-glass-track']==='#34353b'
  const tokens = trackTokens(dark)
  trackRect(ctx,80*u,64*u,length*u,32*u,Math.min(length/2,16)*u)
  ctx.fillStyle = tokens.track
  ctx.fill()
  if (fraction>0) {
    trackRect(ctx,80*u,64*u,Math.min(length,Math.max(32,length*fraction))*u,32*u,Math.min(length/2,16)*u)
    ctx.fillStyle = trackAccent('',palette) || tokens.accent
    ctx.fill()
  }
  return finish(ctx,rangeLens(fraction,press,stretch,length),rangeUnit,u,dark,
    palette?.['--mobile-workspace-surface'] || '',light)
}

export function paintCheck(ctx:Context, unit:number, progress:number, press:number, square:boolean,
  color:string, palette:Palette, light:Light, workbench = false) {
  const u = beginTrack(ctx,180,260,unit)
  if (!u) return false
  const dark = palette?.['--mobile-glass-track']==='#34353b'
  const tokens = trackTokens(dark)
  const p = Math.max(0,Math.min(1,progress))
  const accent = trackAccent(color,palette) || tokens.accent
  const lens = drawCheck(ctx,u,p,press,square,tokens,accent,
    (!color && palette?.['--mobile-workspace-on-accent']) || '#fff')
  // #ifdef APP-HARMONY || APP-ANDROID
  // The vector lens cannot refract the 100-unit colour disc out to its rim.
  // Extend only the pigment, leaving the animated mark at its original size.
  const authWell = !dark && (workbench || palette?.['--mobile-auth-workspace-material'] === '1')
  if (!square && (p > 0 || authWell) && typeof ctx.clip === 'function') {
    const outer = lens.radius * u
    const x = lens.x * u, y = lens.y * u
    // Overlap the antialiased well by at most one backing pixel on selection.
    const inner = 50 * u - Math.min(1,5 * u) * p
    ctx.save()
    try {
      ctx.beginPath()
      ctx.arc(x,y,(inner + outer) / 2,0,Math.PI * 2)
      ctx.closePath()
      ctx.lineWidth = outer - inner
      if (authWell && p < 1) {
        ctx.strokeStyle = tokens.well
        ctx.stroke()
      }
      if (p > 0) {
        ctx.strokeStyle = accent
        ctx.globalAlpha = p
        ctx.stroke()
      }
      // Reproduce the H5 well's inner shade under the moving rim. The
      // clear centre on selection keeps the white check at full brightness.
      if (authWell && typeof ctx.createRadialGradient === 'function') {
        const shade = ctx.createRadialGradient(x,y,0,x,y,outer)
        const ink = (strength:number) => 'rgba(0,0,0,' + (strength * lens.inner).toFixed(3) + ')'
        shade.addColorStop(0,ink(.65 * (1 - p)))
        shade.addColorStop(.35,ink(.8 * (1 - p)))
        shade.addColorStop(.8,ink(1.45 - .45 * p))
        shade.addColorStop(1,ink(.35))
        ctx.globalAlpha = 1
        ctx.beginPath()
        ctx.arc(x,y,outer,0,Math.PI * 2)
        ctx.fillStyle = shade
        ctx.fill()
      }
    } finally { ctx.restore() }
  }
  // #endif
  return finish(ctx,lens,unit,u,dark,palette?.['--mobile-workspace-surface'] || '',light)
}

// Geometry and optical terms from GlassLens and engine.ts (eb79ea7).
// The lens covers the native text only after its label texture is available.
type TabLens = NonNullable<ReturnType<ReturnType<typeof tabMotion>['lens']>>
export function paintTabs(ctx:Context, w:number, h:number, top:number, bottom:number,
  shape:TabLens, palette:Palette, light:Light, labels:ReturnType<typeof tabInkLayer>,
  hybrid?:{track:string;mark:number}) {
  const d=beginTrack(ctx,w+32,h+top+bottom,1)
  if (!d) return false
  const dark=palette?.['--mobile-glass-track']==='#34353b'
  const p=shape.strength, unit=shape.unit
  const fill=hybrid?'#000000':dark?'#404040':'#ffffff'
  const lens:LensState={
    x:(shape.x+16)/unit, y:(shape.y+top)/unit, hx:shape.hx/unit, hy:shape.hy/unit,
    radius:999, stretchX:1, stretchY:1, shiftX:0,
    bevel:33.6+(55.8-33.6)*p, refract:(6+31*p)*.9*(.06+.94*p),
    mag:.12*p, disp:.12*p, blurCenter:4-3.65*p, blurEdge:4-1.8*p,
    frost:1-p, frostCenter:fill, frostEdge:fill, rim:.55*p, caustic:.08*p, inner:.1*p, topRefl:.3*p,
    shadowOpacity:.12*(.55+.45*p)*p, shadowSoftness:30.6*(.6+.4*p), shadowOffset:19.8*(.5+.5*p),
  }
  light.record({...lens,x:shape.x+16,y:shape.y+top,hx:shape.hx,hy:shape.hy})
  // A non-button GlassLens uses the host's choice light (selectReach/selectSpread).
  const reach=1.6+1.2*shape.spread
  const lighting:TrackLight={
    x:light.x/unit,y:light.y/unit,span:Math.min(180,Math.max(36,1.8*Math.max(shape.hx,shape.hy)))/unit,
    glow:shape.glow ? {amount:shape.glow,radius:h*reach/unit} : undefined,
    strength:light.strength*(dark ? .16 : .3),aim:-Math.PI/2,mix:0,
  }
  // #ifdef APP-HARMONY || APP-ANDROID
  if (typeof ctx.clip==='function') {
    if (!labels.items.length) return false
    return paintVectorLens(ctx,lens,unit*d,dark,lighting,d,{items:labels.items,top,hybrid}) ? 'overlay' : false
  }
  // #endif
  const mask=labels.read(ctx,d,top,dark,bottom)
  const surface=palette?.['--mobile-workspace-surface'] || (dark?'#17181c':'#f5f5f7')
  trackRect(ctx,16*d,top*d,w*d,h*d,Math.min(w/2,h/2,24)*d)
  ctx.fillStyle=hybrid?.track ?? (dark?'rgba(255,255,255,.08)':'rgba(0,0,0,.05)')
  ctx.fill()
  if (hybrid) {
    // GlassLens.paintTrack clears the translucent mark under the lens.
    // There is no opaque frost to clear on the lens itself.
    trackRect(ctx,(shape.x+16-shape.hx)*d,(shape.y+top-shape.hy)*d,
      2*shape.hx*d,2*shape.hy*d,Math.min(shape.hx,shape.hy)*d)
    ctx.fillStyle='rgba(0,0,0,'+hybrid.mark*(1-p)+')'
    ctx.fill()
    lens.frost=0
    lens.blurCenter=.35*p
    lens.blurEdge=2.2*p
  }
  paintTrackLens(ctx,lens,unit*d,trackTokens(dark),surface,lighting,true,mask ? {mask,value:dark ? 255 : 23,surround:labels.surround} : undefined)
  return mask ? 'overlay' : 'underlay'
}

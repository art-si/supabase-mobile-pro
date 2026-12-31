// Canvas2D approximation of the GlassLens shader (eb79ea7, MIT).
// The Harmony bridge runs JS pixel loops on the UI thread. Keep the lens,
// its own labels and the track in drawing commands, with no pixel readback.
import type { LensState } from '../../../vendor/liquid-glass/controls/glass/physics'
import type { TrackLight, SwitchRail } from '../render/glass-track-raster'
import { paintPressLight } from './native-glass-surface'
import { trackRect } from '../render/glass-track-optics'
import { drawGlyph, tabCanvasFont, type TabLabelBox } from './native-glass-tab-ink'

type Context = CanvasRenderingContext2D
type Tabs = { items: TabLabelBox[]; top: number; hybrid?: { track:string; mark:number } }
type Rail = SwitchRail & { track: string }

function paintInk(ctx:Context, tabs:Tabs, dark:boolean, lens:LensState, u:number, d:number) {
  const x=lens.x*u, y=lens.y*u
  const hx=lens.hx*u, hy=lens.hy*u, zoom=1+lens.mag
  const edge=Math.min(hx,hy,lens.bevel*.35*u)
  // The reference inverse sample turns back just inside the bevel.
  // Split there so the outer strokes are reflected along a curved cap.
  const inset=edge*.73
  const cut=hx-inset
  function sample(depth:number) {
    const fall=1-depth/(lens.bevel*.35*u)
    const relief=Math.sqrt(1-(1-(depth/(lens.bevel*u))**(1/1.4))**2)
    const bend=lens.refract*u*(fall*fall*(3-2*fall))**1.6
    return (hx-depth)/(1+lens.mag*relief)-bend
  }
  const boundary=Math.max(cut*.6,sample(inset))
  const middle=cut/boundary
  // The outside branch reaches its minimum a little inside the rim.
  // Average that point with the edge instead of stretching one flat
  // texel over the entire cap when the slope changes sign.
  const delta=(sample(0)+sample(inset*.18))*.5-boundary
  const stretch=inset/((delta<0?-1:1)*Math.max(inset*.45,Math.abs(delta)))
  const origin=cut-stretch*boundary
  const ry=1/Math.max(.65,1/zoom-lens.refract*u*.12/hy)
  const radius=Math.min(hx,hy)-inset
  // The two halves meet at y=0. At the top and bottom of the font
  // line, join the central sample at the actual circular boundary.
  const bend=Math.min(1,lens.mag/.12)
  const split=lens.refract*u*lens.disp*.35
  const ink=dark?'#fff':'#171717'
  ctx.fillStyle=ctx.strokeStyle=ink
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  for (const item of tabs.items) {
    const cx=(item.x+16)*d-x, cy=(item.y+tabs.top)*d-y
    const half=item.width*d/2, icon=item.icon ? 24*d : 0
    if (cx-half-icon>hx || cx+half < -hx || Math.abs(cy)>hy+item.size*d) continue
    // Font sizes and measureText use different units on some Vapor hosts.
    // Anchor to the measured native line instead of scaling the font twice.
  tabCanvasFont(ctx,item.weight,item.size,false,item.family)
    const width=ctx.measureText(item.label).width
    if (!(width>0)) return false
    const scale=2*half/width
    const rise=Math.min(item.size*d*.62*ry,radius*.8)
    const sag=radius-Math.sqrt(radius*radius-rise*rise)
    const tilt=bend*(1-stretch/middle)*sag/Math.max(rise,1)
    function band(side:number, origin:number, sx:number, sy:number, halfLine=0) {
      const reach=side ? hx : cut
      const start=side ? Math.max(0,hx-hy) : -reach
      const a=(start-side*origin)/sx, b=(reach-side*origin)/sx
      const min=side<0 ? -Math.max(a,b) : Math.min(a,b)
      const max=side<0 ? -Math.min(a,b) : Math.max(a,b)
      if (min>cx+half || max<cx-half-icon) return
      ctx.save()
      try {
        const r=radius
        if (!side) {
          trackRect(ctx,x-cut,y-hy+inset,2*cut,2*(hy-inset),r)
        } else {
          const center=x+side*(cut-r)
          ctx.beginPath()
          ctx.moveTo(center,y-hy)
          ctx.arc(center,y,r,-Math.PI/2,Math.PI/2,side<0)
          ctx.lineTo(center,y+hy)
          ctx.lineTo(x+side*hx,y+hy)
          ctx.lineTo(x+side*hx,y-hy)
          ctx.closePath()
        }
        ctx.clip()
        if (halfLine) {
          ctx.beginPath()
          ctx.rect(x-hx,halfLine<0 ? y-hy : y,2*hx,hy)
          ctx.clip()
          ctx.translate(x,y)
          ctx.transform(1,0,-side*halfLine*tilt,1,0,0)
          ctx.translate(origin+cx*sx,cy*sy)
        } else ctx.translate(x+origin+cx*sx,y+cy*sy)
        ctx.scale(sx,sy)
        if (item.icon && item.glyph && !drawGlyph(ctx,item.glyph,-half-icon,0,d)) return false
        ctx.scale(scale,scale)
        if (side && split>.05) {
          // engine.ts bends red and blue by ±dispersion × .35. Apply
          // the shift in label space, never to the stationary native ink.
          const offset=side*split/scale
          ctx.globalAlpha=.34*bend
          ctx.fillStyle=dark?'#ffad70':'#2858af'
          ctx.fillText(item.label,offset,0)
          ctx.fillStyle=dark?'#82bdff':'#a34e21'
          ctx.fillText(item.label,-offset,0)
          ctx.fillStyle=ink
          ctx.globalAlpha=1-.19*bend
        }
        ctx.fillText(item.label,0,0)
      } finally { ctx.restore() }
    }
    if (band(0,0,middle,zoom)===false) return false
    for (const side of [-1,1]) {
      if (tilt>.01 && typeof ctx.transform==='function') {
        if (band(side,side*origin,stretch,ry,-1)===false || band(side,side*origin,stretch,ry,1)===false) return false
      } else if (band(side,side*origin,stretch,ry)===false) return false
    }
  }
  return true
}

export function paintVectorLens(ctx:Context, lens:LensState, u:number, dark:boolean,
  light:TrackLight, density:number, tabs?:Tabs, rail?:Rail) {
  const x=lens.x*u, y=lens.y*u, hx=lens.hx*lens.stretchX*u, hy=lens.hy*lens.stretchY*u
  const radius=Math.min(hx,hy,lens.radius*u), p=1-lens.frost
  const left=x-hx, top=y-hy
  ctx.save()
  try {
    if (rail) {
      trackRect(ctx,rail.x,rail.y,rail.width,rail.height,rail.height/2)
      ctx.fillStyle=rail.track
      ctx.fill()
      ctx.globalAlpha=rail.opacity
      ctx.fillStyle=rail.accent
      ctx.fill()
      ctx.globalAlpha=1
    }
    trackRect(ctx,left,top,hx*2,hy*2,radius)
    ctx.shadowColor='rgba(0,0,0,'+lens.shadowOpacity.toFixed(3)+')'
    // The bridge converts offsets to vp, but forwards blur unchanged.
    ctx.shadowBlur=lens.shadowSoftness*u/density
    ctx.shadowOffsetY=lens.shadowOffset*u
    if (tabs || rail) {
      ctx.fillStyle=rail?.track ?? tabs?.hybrid?.track ?? (dark?'#3a393e':'#dfe1e3')
      ctx.fill()
      ctx.shadowColor='transparent'
      if (rail) {
        ctx.globalAlpha=rail.opacity
        ctx.fillStyle=rail.accent
        ctx.fill()
        ctx.globalAlpha=1
      }
    }
    if (lens.frost>0) {
      ctx.globalAlpha=lens.frost*(tabs?.hybrid?.mark ?? 1)
      ctx.fillStyle=lens.frostCenter || '#fff'
      ctx.fill()
      ctx.globalAlpha=1
    }
    const rim=ctx.createLinearGradient(0,top,0,y+hy)
    const contrast=dark ? .36 : 1
    rim.addColorStop(0,'rgba(24,24,48,'+(lens.inner*contrast*1.9).toFixed(3)+')')
    rim.addColorStop(.16,'rgba(60,60,84,'+(lens.topRefl*contrast*.42).toFixed(3)+')')
    rim.addColorStop(.69,'rgba(98,98,118,0)')
    rim.addColorStop(.85,'rgba(255,255,255,'+(lens.rim*contrast*.35).toFixed(3)+')')
    rim.addColorStop(1,'rgba(255,255,255,'+(lens.rim*contrast*.36).toFixed(3)+')')
    ctx.fillStyle=rim
    ctx.fill()
    ctx.shadowColor='transparent'
    ctx.lineWidth=Math.max(1,2.4*u)
    const edge=ctx.createLinearGradient(left,top,x+hx,y+hy)
    const shine=lens.rim*(dark ? .32 : 1)
    edge.addColorStop(0,'rgba(84,124,159,'+(shine*.75).toFixed(3)+')')
    edge.addColorStop(.5,'rgba(255,255,255,'+(shine*.9).toFixed(3)+')')
    edge.addColorStop(1,'rgba(255,255,255,'+(shine*1.4).toFixed(3)+')')
    ctx.strokeStyle=edge
    ctx.stroke()
    ctx.clip()
    if ((tabs || rail) && p>0) {
      const shade=ctx.createLinearGradient(left,0,x+hx,0)
      const stop=Math.min(.5,radius/hx)
      const side='rgba(30,32,55,'+(lens.inner*(rail ? 2.1 : dark ? 1.2 : .95)).toFixed(3)+')'
      shade.addColorStop(0,side)
      shade.addColorStop(stop,'rgba(30,32,55,0)')
      shade.addColorStop(1-stop,'rgba(30,32,55,0)')
      shade.addColorStop(1,side)
      ctx.fillStyle=shade
      ctx.fillRect(left,top,hx*2,hy*2)
    }
    // Landing is a centred Gaussian flash below the foreground. Contact
    // is a separate linear light anchored to the first touch, even while
    // the flash is spreading and the finger has already lifted.
    if (tabs && light.glow) {
      ctx.save()
      try {
        ctx.translate(left,top)
        paintPressLight(ctx,2*hx,2*hy,{
          x:hx,y:hy,reach:light.glow.radius*u,amount:light.glow.amount,
          span:0,shine:0,lift:0,
        },dark,true,dark?'#404040':'#dfe1e3')
      } finally { ctx.restore() }
    }
    if (tabs && !paintInk(ctx,tabs,dark,lens,u,density)) return false
    const amount=light.strength*p*(dark ? .36 : 1)
    if (amount>0) {
      const px=x+light.x*u, py=y+light.y*u
      const glow=ctx.createRadialGradient(px,py,0,px,py,light.span*u)
      glow.addColorStop(0,'rgba(255,255,255,'+Math.min(.65,amount).toFixed(3)+')')
      glow.addColorStop(1,'rgba(255,255,255,0)')
      ctx.fillStyle=glow
      ctx.fillRect(left,top,2*hx,2*hy)
    }
    return true
  } finally { ctx.restore() }
}

// CPU translation of controls/glass/runtime.ts (tracks) and engine.ts (GlassLens).
// Copyright (c) 2026 Bilal Abdullah Gürşen. MIT, see vendor/liquid-glass/LICENSE.
// Only the control's painted track is sampled. No screen capture or DOM rasterisation.
import type { LensState } from '../../../vendor/liquid-glass/controls/glass/physics'
import { hexToRgb, type GlassTokens } from '../../../vendor/liquid-glass/controls/glass/tokens'

const gamma = 1 / 2.2
const cool = [.82, .9, 1.08], warm = [1.2, .95, .78], blue = [.12, .6, 1.2], caustic = [1, .92, .86]
const clamp = (v:number) => Math.min(1, Math.max(0,v))
const mix = (a:number, b:number, t:number) => a + (b-a)*t
function smooth(a:number, b:number, value:number) {
  const t = clamp((value-a)/(b-a))
  return t*t*(3-2*t)
}

export interface TrackLight {
  x:number
  y:number
  span:number
  strength:number
  glow?:{amount:number; radius:number}
  aim:number
  mix:number
}

// Bilinear lookup in the track already composited over --glass-surface.
function sample(rgb:Uint8ClampedArray, w:number, h:number, x:number, y:number, channel:number) {
  x = Math.max(0,Math.min(w-1,x))
  y = Math.max(0,Math.min(h-1,y))
  const ix = Math.floor(x), iy = Math.floor(y)
  const a = (iy*w+ix)*4+channel, b = ix<w-1 ? a+4 : a
  const dy = iy<h-1 ? 4*w : 0
  return mix(mix(rgb[a],rgb[b],x-ix),mix(rgb[a+dy],rgb[b+dy],x-ix),y-iy)/255
}

// Like textureLod in the shader, use the two nearest levels of the track.
// Most 1x frames need no downsampling. Opaque resting knobs need no texture.
type Level = { data:Uint8ClampedArray; w:number; h:number }
function trackLevels(data:Uint8ClampedArray, w:number, h:number, maxLevel:number) {
  const levels:Level[] = [{data,w,h}]
  while (levels.length<=Math.ceil(maxLevel) && w>=2 && h>=2) {
    const width = w>>1, height = h>>1
    const next = new Uint8ClampedArray(width*height*4)
    for (let y=0;y<height;y++) {
      for (let x=0;x<width;x++) {
        const a = 8*(y*w+x), b = a+4*w
        for (let c=0;c<3;c++) next[4*(y*width+x)+c] = (data[a+c]+data[a+4+c]+data[b+c]+data[b+4+c])*.25
      }
    }
    levels.push({data:next,w:width,h:height})
    data = next
    w = width
    h = height
  }
  return levels
}

function refract(levels:Level[], lod:number, x:number, y:number, c:number) {
  const i = Math.min(Math.floor(lod),levels.length-1)
  const a = levels[i], b = levels[i+1]
  x = (x+.5)/(1<<i)
  y = (y+.5)/(1<<i)
  const value = sample(a.data,a.w,a.h,x-.5,y-.5,c)
  return b && lod>i ? mix(value,sample(b.data,b.w,b.h,x*.5-.5,y*.5-.5,c),lod-i) : value
}

// Canvas paths can quantise the track edges to quarter pixels on a
// software surface. Resolve both fills at the pixel centre instead, before
// refraction. Positions and sizes here are in backing-store pixels.
export type SwitchRail = {
  x:number; y:number; width:number; height:number; accent:string; opacity:number
}

function rasterSwitch(data:Uint8ClampedArray, stride:number, x0:number, y0:number, rail:SwitchRail, track:string) {
  const radius=rail.height/2, cy=rail.y+radius
  const left=rail.x+radius, right=rail.x+rail.width-radius
  const base=hexToRgb(track), tint=hexToRgb(rail.accent)
  const endX=Math.ceil(rail.x+rail.width), endY=Math.ceil(rail.y+rail.height)
  const solid=(radius-.5)**2, outside=(radius+.5)**2
  for(let j=Math.floor(rail.y);j<endY;j++) {
    const yy=(j+.5-cy)**2
    for(let i=Math.floor(rail.x);i<endX;i++) {
      const x=i+.5
      const d2=yy+Math.max(left-x,x-right,0)**2
      if (d2>=outside) continue
      // Linearise the circle at the edge. Straight spans have exact
      // fractional coverage. Only boundary pixels need a square root.
      const cover=d2<=solid ? 1 : x>=left && x<=right
        ? radius+.5-Math.abs(j+.5-cy)
        : clamp(.5+(radius*radius-d2)/(2*Math.sqrt(d2)))
      if (!cover) continue
      // drawTrack paints the accent over the neutral rail. The two passes
      // have separate alpha coverage, even at the same rounded boundary.
      const over=cover*rail.opacity
      const alpha=over+cover*(1-over)
      const p=((j-y0)*stride+i-x0)*4
      for (let c=0;c<3;c++) data[p+c]=255*mix(base[c],tint[c],over/alpha)
      data[p+3]=255*alpha
    }
  }
}

export function paintTrackLens(ctx:CanvasRenderingContext2D, lens:LensState, u:number,
  colors:GlassTokens, surface:string, light:TrackLight, lensOnly:boolean|'overlay'=false,
  ink?:{mask:Uint8Array; value:number; surround?:{reach:number; sample:(x:number,y:number)=>number}},
  rail?:SwitchRail) {
  if (lens.visible === false) return
  const { hx, hy, stretchX:sx, stretchY:sy, shadowSoftness:soft, shadowOffset:offset } = lens
  const radius = Math.max(0, Math.min(lens.radius, hx-.5, hy-.5))
  const bevel = Math.max(1,lens.bevel)
  const { width, height } = ctx.canvas
  // Bound readback even for very wide sliders. Include the refracted samples
  // and the ambient shadow, which can both extend outside the stretched cap.
  const pad = Math.max(soft*1.5+Math.abs(offset)*1.6, Math.abs(lens.shiftX)+Math.abs(lens.refract)*(1+.35*lens.disp))
  const rx = (hx+pad)*Math.max(1,sx)*u+3, ry = (hy+pad)*Math.max(1,sy)*u+3
  const x0 = Math.max(0,Math.floor(Math.min(lens.x*u-rx,rail?.x ?? width)))
  const y0 = Math.max(0,Math.floor(Math.min(lens.y*u-ry,rail?.y ?? height)))
  const w = Math.min(width,Math.ceil(Math.max(lens.x*u+rx,rail ? rail.x+rail.width : 0)))-x0
  const h = Math.min(height,Math.ceil(Math.max(lens.y*u+ry,rail ? rail.y+rail.height : 0)))-y0
  if (w<=0 || h<=0) return
  const frame = ctx.getImageData(x0,y0,w,h)
  const data = frame.data
  if (rail) rasterSwitch(data,w,x0,y0,rail,colors.track)
  const center = hexToRgb(lens.frostCenter ?? colors.frostCenter)
  const edge = hexToRgb(lens.frostEdge ?? colors.frostEdge)
  const bg = hexToRgb(surface.startsWith('#') ? surface : colors.surface)
  // GlassLens uses the page's reflected colour on its far rim. Native tabs
  // have a surface token, not access to the surrounding page's pixels.
  const peak = Math.max(...bg,.0001)
  const bounce = lensOnly ? bg.map(c=>mix(1,c/peak,smooth(.08,.5,peak)*clamp((1-lens.frost)/.4))) : null
  const ambient=ink?.surround
  const strength=1-lens.frost
  const mirror=strength*clamp(strength/.4)
  const mirrorDepth=.58*Math.max(1,Math.min(hx,hy,(ambient?.reach || Infinity)/u))
  const channels = [0,0,0]
  // A cleared search canvas refracts a single colour at every mip level.
  // Avoid allocating and resampling a full texture pyramid at phone DPR.
  let uniform = lensOnly === true && !ink && !rail && lens.frost < 1
  if (uniform) {
    for (let i=3;i<data.length;i+=4) {
      if (data[i]) { uniform = false; break }
    }
  }
  const source = lens.frost<1 && !uniform ? data.slice() : null
  if (source) {
    for (let i=0;i<source.length;i+=4) {
      const a = source[i+3]/255
      const text=ink ? ink.mask[(y0+Math.floor(i/(4*w)))*width+x0+i/4%w]/255 : 0
      if (a===1 && !text) continue
      for (let c=0;c<3;c++) {
        const track=mix(bg[c]*255,source[i+c],a)
        source[i+c]=ink && text ? mix(track,ink.value,text) : track
      }
    }
  }

  // The native buttons remain visible outside the moving lens. Under it,
  // the cached mask supplies the refracted ink and the sharp landing layer.
  // A sliding thumb shares the canvas with its own translucent track.
  if (lensOnly === true) {
    ctx.clearRect(0,0,width,height)
    data.fill(0)
  }
  const shiftLOD = Math.log2(u/2.27)
  const levels = source && trackLevels(source,w,h,Math.max(lens.blurCenter,lens.blurEdge)+shiftLOD)
  const distance = (x:number,y:number) => {
    const qx = Math.abs(x)-hx+radius, qy = Math.abs(y)-hy+radius
    return (qx>0 && qy>0 ? Math.sqrt(qx*qx+qy*qy) : Math.max(qx,qy))-radius
  }
  const relief = (d:number) => d>=0 ? 0 : d<=-bevel ? 1 : Math.sqrt(1-(1-(-d/bevel)**(1/1.4))**2)
  const rimW = Math.max(1,1.1/u)
  const lean = light.mix*.4, aimX = Math.cos(light.aim), aimY = Math.sin(light.aim)
  for (let j=0;j<h;j++) {
    const py = j+y0+.5, y = (py/u-lens.y)/sy, ny = y/hy
    for (let i=0;i<w;i++) {
      const px = i+x0+.5, x = (px/u-lens.x)/sx, nx = x/hx
      const d = distance(x,y)
      const p = (j*w+i)*4
      let keep = 1
      if (d>-4 && lens.shadowOpacity>0) {
        const near = 1-smooth(-6,soft,distance(x,y-offset))
        const far = 1-smooth(-10,1.5*soft,distance(x,y-offset*1.6))
        const shadow = (near+far)*lens.shadowOpacity*(.08+.92*smooth(-.1,.9,ny))*smooth(-4,14,d)
        keep = (1-Math.min(.85,shadow)*smooth(0,14,Math.min(px,py,width-px,height-py)))**gamma
      }
      // GLSL fwidth uses neighbouring fragments in 2x2 blocks, from bottom left.
      let mask = 0
      if (Math.abs(d)<2.5/u) {
        const dx = 1/(u*sx), dy = 1/(u*sy)
        const ax = x-((x0+i)%2)*dx, ay = y+((height-y0-j-1)%2)*dy
        const origin = distance(ax,ay)
        const aa = Math.max(.0001,Math.abs(distance(ax+dx,ay)-origin)+Math.abs(distance(ax,ay-dy)-origin))
        mask = smooth(aa,-aa,d)
      } else if (d<0) mask = 1
      if (!mask && keep===1) continue
      const a = data[p+3]/255
      const alpha = mix(a+(1-a)*(1-keep),1,mask)
      data[p+3] = alpha*255
      if (!data[p+3]) {
        data[p] = data[p+1] = data[p+2] = 0
        continue
      }
      const base = (1-mask)*a*keep
      if (!mask) {
        for (let c=0;c<3;c++) data[p+c] *= base/alpha
        continue
      }

      const z = relief(d), depth = 1-z
      const dx = distance(x+1.25,y), dy = distance(x,y+1.25)
      const length = Math.sqrt((dx-d)**2+(dy-d)**2) || 1
      const vx = (dx-d)/length, vy = (dy-d)/length
      const normalZ = 1/Math.sqrt(1+((relief(dx)-z)*33.6)**2+((relief(dy)-z)*33.6)**2)
      const up = Math.max(0,-vy), down = Math.max(0,vy), left = Math.max(0,-vx), right = Math.max(0,vx)
      const inner = lens.inner
      const shade = (
        clamp(1-smooth(-.19*bevel,-.024*bevel,d)*(up+.6*left+.3*right+.15*down)*inner*2.2) *
        clamp(1-smooth(-.73*bevel,-.13*bevel,d)*left*inner*2) *
        clamp(1-Math.exp(-(((d+.45*bevel)/(.26*bevel))**2))*(.9*right+.5*up+.4*left+.3*down)*inner*1.5)
      )**gamma
      const cos = vx*aimX+vy*aimY, facing = Math.max(0,cos), away = Math.max(0,-cos)
      const studio = .9*right*right*Math.exp(-y*y/900)+.2*down*down+.55*left*left
      const line = smooth(rimW*1.6,0,Math.abs(d+rimW*1.8))
      const rim = line*mix(studio,.9*facing*facing+.55*away*away,lean)*lens.rim
        + (lensOnly && lens.rim<.001 ? 0 : (1-normalZ)**6*mix(right,facing,lean)*.02)
      const caustics = smooth(.72,.98,depth)*down*lens.caustic
      const shine = light.strength*Math.max(0,1-Math.sqrt((x*sx-light.x)**2+(y*sy-light.y)**2)/light.span)
      const reflection = smooth(.75,-.05,ny)*(1-.12*nx)*lens.topRefl*.6+(lensOnly ? .02*(1-lens.frost) : .02)
      const foreground=ink ? ink.mask[(j+y0)*width+i+x0]/255*mask*lens.frost : 0
      const frost = depth**1.6
      const zoom = 1/(1+lens.mag*z)
      const tx = (lens.x+lens.shiftX+x*zoom)*u-x0-.5, ty = (lens.y+y*zoom)*u-y0-.5
      const bevelEdge = smooth(.35*bevel,0,-d)
      const bend = -lens.refract*u*bevelEdge**1.6
      const lod = Math.max(0,mix(lens.blurCenter,lens.blurEdge,bevelEdge**1.3)+shiftLOD)
      for (let c=0;c<3;c++) {
        const shift = bend*(1+(1-c)*lens.disp*.35)
        const sampled = uniform ? bg[c] : levels ? refract(levels,lod,tx+vx*shift,ty+vy*shift,c) : 0
        const glass = sampled ? sampled*clamp(1-reflection*(c===2 ? .72 : 1))**gamma : 0
        const tint = mix(glass,mix(center[c],edge[c],frost),lens.frost)
        if (bounce) {
          const rimColor = mix(mix(1,bounce[c],down*.6),bounce[c]*.6,mix(left,away,lean)*.85)
          channels[c]=tint*shade+rimColor*rim
        } else {
          const rimColor = mix(mix(1,mix(cool[c],warm[c],smooth(.1,-.5,nx)),down*.6),blue[c],mix(left,away,lean)*.85)
          const lit = mix(tint*shade+rimColor*rim+caustic[c]*caustics,1,shine)
          data[p+c]=(data[p+c]*base+255*mask*clamp(lit))/alpha
        }
      }
      if (!bounce) continue
      // Follow the soft near, middle and far reflections in engine.ts.
      if (ambient && mirror && -d<mirrorDepth) {
        const fall=1-clamp(-d/mirrorDepth)
        const ahead=ambient.reach*fall
        const rx=px-vx*d*u, ry=py-vy*d*u
        let seen=0, under=0
        for(let n=0;n<3;n++) {
          const look=ahead*(.4+.3*n), back=Math.min(look,Math.min(hx,hy)*u)
          const weight=n===0 ? .25 : n===1 ? .35 : .4
          seen+=weight*ambient.sample(rx+vx*look,ry+vy*look)
          under+=weight*ambient.sample(rx-vx*back,ry-vy*back)
        }
        under*=smooth(.08,.24,Math.abs(under))
        const difference=seen-under
        const amount=clamp(1.8*Math.abs(difference))*mirror*Math.max(line,.7*fall*smooth(0,1.8*rimW,-d))
        for(let c=0;c<3;c++) {
          if (difference<0) channels[c]*=1-.65*amount
          else channels[c]+=Math.max(0,1-channels[c])*amount
        }
      }
      // Apply landing luminance before press light and the sharp foreground.
      let gain=1
      if (light.glow) {
        const amount=light.glow.amount*Math.exp(-(x*x+y*y)/(light.glow.radius**2))
        const luma=Math.max(.0001,.2126*channels[0]+.7152*channels[1]+.0722*channels[2])
        gain=luma**(1/(1+amount)-1)
      }
      const cover=foreground+(1-foreground)*alpha
      data[p+3]=255*cover
      for (let c=0;c<3;c++) {
        const lit=mix(channels[c]*gain,1,shine)+caustic[c]*caustics
        const under=lensOnly==='overlay' ? data[p+c]*base : 0
        data[p+c]=((under+255*mask*clamp(lit))*(1-foreground)+(ink ? ink.value*foreground : 0))/cover
      }
    }
  }
  ctx.putImageData(frame,x0,y0)
}

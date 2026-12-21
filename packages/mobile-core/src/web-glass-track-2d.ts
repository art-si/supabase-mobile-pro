// Lightweight path for WebViews without WebGL2. Only resample the control's
// own painted track. No capture of the page, text or neighbouring controls.
import type { GlassViewHandle, GlassViewSpec } from './vendor/liquid-glass/controls/glass/runtime'
import { glassTokens } from './vendor/liquid-glass/controls/glass/tokens'
import { roundRect } from './vendor/liquid-glass/controls/glass/draw'

export function bindCanvasTrack(canvas: HTMLCanvasElement, spec: () => GlassViewSpec): GlassViewHandle {
  const layer = document.createElement('canvas')
  const track = layer.getContext('2d')
  const ctx = canvas.getContext('2d')
  if (!track || !ctx || typeof ctx.roundRect !== 'function') throw Error('Canvas track unavailable')
  let raf = 0, last = 0, renders = 0, ms = 0
  function invalidate() {
    if (!raf) raf = requestAnimationFrame(frame)
  }
  function frame(now:number) {
    raf = 0
    const start = performance.now()
    const view = spec()
    const moving = view.step?.(last ? Math.min((now - last) / 1000, 1/30) : 1/60, false)
    last = moving ? now : 0
    const {width:w, height:h, unit:u} = view
    if (!ctx || !track || !w || !h) return
    const d = Math.min(devicePixelRatio || 1, 3)
    if (canvas.width !== Math.round(d*w) || canvas.height !== Math.round(d*h)) {
      layer.width = canvas.width = Math.round(d*w)
      layer.height = canvas.height = Math.round(d*h)
    }
    const theme = canvas.dataset.theme === 'dark' ? 'dark' : 'light'
    const colors = glassTokens[theme]
    for (const context of [track,ctx]) {
      context.setTransform(d,0,0,d,0,0)
      context.clearRect(0,0,w,h)
    }
    const lens = view.draw(track,ctx,colors,theme)
    ctx.drawImage(layer,0,0,w,h)
    const x = lens.x*u, y = lens.y*u, rx = lens.hx*u*lens.stretchX, ry = lens.hy*u*lens.stretchY
    const r = lens.radius*u
    roundRect(ctx,x-rx,y-ry,2*rx,2*ry,r)
    ctx.save()
    ctx.shadowBlur = d*lens.shadowSoftness*u
    ctx.shadowOffsetY = d*lens.shadowOffset*u
    ctx.shadowColor = 'rgba(0,0,0,' + lens.shadowOpacity + ')'
    ctx.fillStyle = colors.surface
    ctx.fill()
    ctx.restore()
    // Concentric clips bend the track most at the bevel, leaving the centre clear.
    if (lens.frost < 1) {
      // Precompose the empty area once. Filling it again inside each
      // anti-aliased clip would leave visible seams between refraction bands.
      track.save()
      track.globalCompositeOperation = 'destination-over'
      track.fillStyle = colors.surface
      track.fillRect(0,0,w,h)
      track.restore()
      const bevel = Math.min(rx,ry,lens.bevel*u)
      for (let i=0; i<=8; i++) {
        const depth = bevel*i/9
        const zoom = 1 + lens.refract*u / Math.max(1, rx) * (1-i/8)**2
        ctx.save()
        roundRect(ctx,x-rx+depth,y-ry+depth,2*(rx-depth),2*(ry-depth),r-depth)
        ctx.clip()
        ctx.drawImage(layer,x*(1-zoom)+lens.shiftX*u,y*(1-zoom),w*zoom,h*zoom)
        ctx.restore()
      }
    }
    roundRect(ctx,x-rx,y-ry,2*rx,2*ry,r)
    ctx.save()
    const tint = ctx.createLinearGradient(x,y-ry,x,y+ry)
    tint.addColorStop(0,lens.frostCenter || colors.frostCenter)
    tint.addColorStop(1,lens.frostEdge || colors.frostEdge)
    ctx.globalAlpha = lens.frost
    ctx.fillStyle = tint
    ctx.fill()
    ctx.globalAlpha = 1-lens.frost
    const light = ctx.createLinearGradient(x,y-ry,x,y+ry)
    light.addColorStop(0,'rgba(255,255,255,'+lens.topRefl+')')
    light.addColorStop(.25,'transparent')
    light.addColorStop(.78,'rgba(0,0,0,'+lens.inner+')')
    light.addColorStop(1,'rgba(255,255,255,'+lens.rim+')')
    ctx.fillStyle = light
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(255,255,255,'+lens.rim+')'
    ctx.stroke()
    ctx.restore()
    renders++
    ms += performance.now()-start
    if (moving) invalidate()
  }
  return { invalidate, dispose() { cancelAnimationFrame(raf) }, stats:()=>({renders,ms}) }
}

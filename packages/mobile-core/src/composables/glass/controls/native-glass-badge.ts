// GlassBadge at eb79ea7 (MIT). The only sampled pixels are this control's
// own paint, never the contents of the card or the screen underneath it.
import { getCurrentInstance, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { badgeInk, badgeMotion, type BadgeBackdrop } from '../../../utils/glass/models/glass-badge-model'
import { trackRect } from '../../../utils/glass/render/glass-track-optics'
import { beginTrack, openTrackCanvas } from '../../../utils/glass/native/native-glass-tracks'
import { paintTrackLens } from '../../../utils/glass/render/glass-track-raster'
import { glassTokens } from '../../../vendor/liquid-glass/controls/glass/tokens'
// #ifdef APP-ANDROID
import { updateGlassBadge } from '../../../utils/glass/render/glass-bridge'
// #endif
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
import { systemInsetsKey } from '../../layout/system-insets'

type Badge = {
  label:string; speed?:number; tint?:number; dotColor?:string
  paint?:string; ink?:string; width?:number
  backdrop?:BadgeBackdrop; accelerated?:boolean
}
type Palette = Record<string,string> | undefined
type Context = CanvasRenderingContext2D
const height = 22, unit = height / 80
const pad = 6, top = 8, bottom = Math.round(height * .9 + pad)
const color = (css:string | undefined, palette:Palette, fallback:string) => {
  const token = css?.match(/^var\((--[\w-]+)\)$/)
  const value = token ? palette?.[token[1]] : css
  return value && !value.startsWith('var(') ? value : fallback
}

function pigments(props:Badge, palette:Palette) {
  const paint = color(props.paint,palette,color(palette?.['--mobile-workspace-accent'],palette,'#3291ff'))
  const ink = color(props.ink,palette,color(palette?.['--mobile-workspace-on-accent'],palette,'#fff'))
  return {paint,ink,dot:color(props.dotColor,palette,ink)}
}

// #ifdef APP-ANDROID
function rgb(value:string) {
  if (/^#[0-9a-f]{3}$/i.test(value)) value = value.replace(/[0-9a-f]/gi,digit => digit + digit)
  return /^#[0-9a-f]{6}$/i.test(value) ? Number.parseInt(value.slice(1),16) : -1
}
// #endif

export function paintBadge(ctx:Context, props:Badge, width:number, palette:Palette, phase:number, still:boolean) {
  const w = width + pad * 2, h = height + top + bottom
  const d = beginTrack(ctx,w,h,1)
  if (!d || !ctx.measureText || !ctx.fillText || !props.label) return false
  const dark = palette?.['--mobile-glass-track'] === '#34353b'
  const colors = glassTokens[dark ? 'dark' : 'light']
  const surface = props.backdrop?.color ?? color(palette?.['--mobile-workspace-surface'],palette,dark ? '#262626' : '#fff')
  const {paint,ink,dot} = pigments(props,palette)
  ctx.save()
  try {
    ctx.scale(d,d)
    ctx.fillStyle = surface
    ctx.fillRect(0,0,w,h)
    for (const rect of props.backdrop?.rects ?? []) {
      ctx.fillStyle = rect.color
      if (rect.radius) {
        trackRect(ctx,pad+rect.x,top+rect.y,rect.width,rect.height,rect.radius)
        ctx.fill()
      } else {
        ctx.fillRect(pad+rect.x,top+rect.y,rect.width,rect.height)
      }
    }
    ctx.fillStyle = paint
    ctx.globalAlpha = Math.min(1,Math.max(0,props.tint ?? .82))
    ctx.fillRect(0,0,w,h)
    ctx.globalAlpha = 1
    ctx.translate(pad,top)
    // Retain a single-family font if this host rejects a CSS font stack.
    ctx.font = '600 12px sans-serif'
    try {
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif'
    } catch { /* system sans-serif */ }
    if (!(ctx.measureText(props.label).width > 0)) return false
    badgeInk(ctx,props.label,ink,dot,width,height,phase,still)
  } finally {
    ctx.restore()
  }
  paintTrackLens(ctx,{
    x:(pad + width/2)/unit, y:(top + height/2)/unit, hx:width/2/unit, hy:40,
    radius:999, stretchX:1, stretchY:1, shiftX:0, bevel:33.6,
    refract:19.8, mag:.1, disp:.12, blurCenter:0, blurEdge:2.2,
    frost:0, rim:.55, caustic:.08, inner:.1, topRefl:.3,
    shadowOpacity:.1, shadowSoftness:27, shadowOffset:10.8,
  },d*unit,colors,surface,{x:0,y:0,span:1,strength:0,aim:-Math.PI/2,mix:0},true)
  return true
}

export function useNativeBadge(props:Badge, enabled:()=>boolean, width:()=>number) {
  const owner = getCurrentInstance()!
  const id = 'glass-badge-' + owner.uid, canvasId = id + '-canvas'
  const palette = inject(systemInsetsKey,null)
  const motion = badgeMotion()
  const painted = ref(false)
  const frames = createFrameScheduler(draw)
  const nativeStrip = ref(false)
  // #ifdef APP-ANDROID
  let attempts = 0
  function drawStrip() {
    const {paint,ink,dot} = pigments(props,palette?.value)
    const base = rgb(paint), glyph = rgb(ink), mark = rgb(dot)
    if (Math.min(base,glyph,mark) < 0) return -1
    try {
      return updateGlassBadge(id+'-strip',props.label,base,glyph,mark,props.tint ?? .82,motion.phase,reduced)
    } catch { return -1 }
  }
  // #endif
  let ctx:Context | undefined
  let paused = false, disposed = false, reduced = false
  let last = 0, nextCheck = 0, generation = 0
  let timer:ReturnType<typeof setTimeout> | undefined

  function stop() {
    frames.cancel()
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    last = nextCheck = 0
  }
  function visible() {
    const api = uni as unknown as {getElementById?:(id:string)=>{
      getBoundingClientRect:()=>{left:number;top:number;width:number;height:number}
    } | null}
    const r = api.getElementById?.(id)?.getBoundingClientRect()
    if (!r) return true
    const vw = parseFloat(palette?.value['--mobile-window-width'] || '') || Infinity
    const vh = parseFloat(palette?.value['--mobile-window-height'] || '') || Infinity
    return r.width > 0 && r.height > 0 && r.top < vh && r.left < vw &&
      r.top + r.height > 0 && r.left + r.width > 0
  }
  function draw() {
    if (disposed || paused || !enabled() || (!nativeStrip.value && !ctx)) return
    const now = Date.now()
    if (now >= nextCheck) {
      if (!visible()) {
        last = 0
        timer = setTimeout(draw,250)
        return
      }
      nextCheck = now + 200
    }
    // GlassEngine advances on its first visible frame, even after sleep.
    const dt = last ? Math.min(Math.max(0,now-last)/1000,1/30) : 1/60
    if (!reduced) motion.advance(dt,props.speed ?? .4,!!props.accelerated)
    last = now
    // #ifdef APP-ANDROID
    if (nativeStrip.value) {
      const status = drawStrip()
      if (status > 0) {
        attempts = 0
        painted.value = true
        if (!reduced && props.speed !== 0) frames.schedule()
      } else if (status === 0 && ++attempts < 8) {
        frames.schedule()
      } else {
        painted.value = nativeStrip.value = false
        openCanvas(++generation)
      }
      return
    }
    // #endif
    if (!ctx) return
    try {
      painted.value = paintBadge(ctx,props,width(),palette?.value,motion.phase,reduced)
    } catch {
      painted.value = false
    }
    if (painted.value && !reduced && props.speed !== 0) frames.schedule()
  }
  function refresh() {
    stop()
    if (paused || (!nativeStrip.value && !ctx) || !enabled()) return
    reduced = bindGlass('','',false) === 0
    frames.schedule()
  }
  function mount() {
    const ticket = ++generation
    stop()
    ctx = undefined
    painted.value = false
    if (!enabled() || disposed) return
    // #ifdef APP-ANDROID
    nativeStrip.value = true
    attempts = 0
    refresh()
    return
    // #endif
    // #ifndef APP-ANDROID
    openCanvas(ticket)
    // #endif
  }
  function openCanvas(ticket:number) {
    nextTick(()=>{
      if (disposed || ticket !== generation) return
      openTrackCanvas(canvasId,owner.proxy,context=>{
        if (disposed || ticket !== generation) return
        ctx = context
        refresh()
      })
    })
  }
  onMounted(mount)
  watch(enabled,mount,{flush:'post'})
  watch([() => palette?.value, width, () => props.label, () => props.paint,
    () => props.ink, () => props.tint, () => props.dotColor, () => props.speed,
    () => props.backdrop],refresh,{flush:'post'})
  onHide(()=>{ paused = true; stop() })
  onShow(()=>{ paused = false; refresh() })
  onBeforeUnmount(()=>{ disposed = true; stop(); ctx = undefined })
  return {id,canvasId,painted,nativeStrip}
}

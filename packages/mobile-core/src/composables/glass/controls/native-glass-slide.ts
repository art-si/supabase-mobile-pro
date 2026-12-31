import { computed, getCurrentInstance, inject, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { systemInsetsKey } from '../../layout/system-insets'
import { openTrackCanvas } from '../../../utils/glass/native/native-glass-tracks'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
import { slideMotion } from '../../../utils/glass/models/glass-slide-model'
import { paintSlide, slideHeight, slidePad, slideTop, type SlideCache } from '../../../utils/platform/native/interaction/native-slide-paint'

type SlideProps={
  trackId:string; label:string; disabled:boolean; busy:boolean; done?:boolean
  size?:'default'|'xl'; fill?:boolean; idleLabel?:string; pendingLabel?:string; successLabel?:string
  nativeMark?:'stop'|'send'
}
type Rect={left:number;top:number;width:number;height:number}
export function useNativeSlide(props:SlideProps,enabled:()=>boolean,dragging:Ref<boolean>,
  offset:Ref<number>,cancel:()=>void) {
  const owner=getCurrentInstance()!
  const palette=inject(systemInsetsKey,null)
  const canvasId='glass-slide-'+owner.uid
  const painted=ref(false)
  const height=computed(()=>props.size==='xl' ? 96 : 52)
  const width=ref(0)
  const canvasStyle=computed(()=>({
    left:-slidePad(height.value)+'px',top:-slideTop+'px',width:(width.value+2*slidePad(height.value))+'px',
    height:slideHeight(height.value)+'px',opacity:painted.value ? 1 : 0,
  }))
  const frames=createFrameScheduler(draw)
  const cache:SlideCache={}
  let ctx:CanvasRenderingContext2D|undefined
  let motion=slideMotion()
  let last=0, checkAt=0, hintAt=0, startTime=0, attempt=0
  let disposed=false, paused=false, reduced=false, touched=false
  let x=0, y=0, previous=0, light=0
  let timer:ReturnType<typeof setTimeout>|undefined
  function stop() {
    frames.cancel()
    if (timer!==undefined) clearTimeout(timer)
    timer=undefined
    checkAt=last=0
  }
  function wake() {
    if (disposed || paused || !enabled() || !ctx) return
    if (timer!==undefined) clearTimeout(timer)
    timer=undefined
    frames.schedule()
  }
  function later(ms:number) {
    last=0
    timer=setTimeout(wake,ms)
  }
  function bounds() {
    const host=uni as unknown as {getElementById?:(id:string)=>{getBoundingClientRect:()=>Rect}|null}
    return host.getElementById?.(props.trackId)?.getBoundingClientRect()
  }
  function touch(clientX:number,clientY?:number) {
    const rect=bounds()
    if (!rect) return
    x=clientX-rect.left-height.value/2-previous
    y=clientY===undefined ? 0 : clientY-rect.top-height.value/2
    reduced=bindGlass(props.trackId,canvasId,false)===0
    touched=true
    wake()
  }
  function draw() {
    if (!ctx || disposed || paused || !enabled()) return
    const now=Date.now(), h=height.value
    if (now>=checkAt) {
      const rect=bounds()
      const vh=parseFloat(palette?.value['--mobile-window-height'] || '') || Infinity
      if (!rect || rect.width<h+76 || rect.height<1 || rect.top+rect.height<=0 || rect.top>=vh) {
        if (dragging.value) cancel()
        if (!rect || rect.width<h+76) painted.value=false
        later(250)
        return
      }
      checkAt=now+220
      if (width.value!==rect.width) {
        if (width.value && dragging.value) cancel()
        width.value=rect.width
        cache.image=undefined
        frames.schedule()
        return
      }
    }
    const dt=last ? Math.max(0,Math.min(1/30,(now-last)/1000)) : 1/60
    const held=dragging.value
    const idle=!props.busy && !props.done && !props.disabled
    if (idle && !touched && !reduced && now>=hintAt) {
      motion.hint(h)
      hintAt=now+4200
    }
    const frame=motion.step(dt,h,width.value-h,offset.value,held,props.busy,!!props.done,reduced)
    previous=frame.at
    light=reduced ? 0 : light+(Number(held)-light)*Math.min(1,dt*(held ? 17 : 10))
    const moving=frame.moving || (!reduced && Math.abs(light-Number(held))>.005)
    const reuse=idle && !held && !moving && frame.at===0 && !frame.c
    if (!reuse) cache.image=undefined
    const shimmer=idle && !reduced ? (now-startTime)%2000/2000 : -1
    const status=props.done ? props.successLabel || '已提交' : props.pendingLabel || '正在提交…'
    try {
      painted.value=paintSlide(ctx,width.value,h,frame,palette?.value,props.idleLabel || '滑动'+props.label,
        status,props.fill!==false,shimmer,reduced ? 0 : (now-startTime)%800/800*Math.PI*2,
        light,x,y,reuse ? cache : undefined,props.nativeMark)
    } catch { painted.value=false }
    last=moving ? now : 0
    if (!painted.value) return
    if (moving) frames.schedule()
    else if (!reduced && (props.busy || idle)) later(32)
  }
  function refresh() {
    stop()
    cache.image=undefined
    if (!enabled() || paused || disposed) return
    reduced=bindGlass(props.trackId,canvasId,false)===0
    wake()
  }
  function mount() {
    stop()
    const ticket=++attempt
    ctx=undefined
    painted.value=false
    cache.image=undefined
    if (!enabled() || disposed) return
    previous=light=0
    touched=false
    startTime=Date.now()
    hintAt=startTime+4200
    motion=slideMotion()
    openTrackCanvas(canvasId,owner.proxy,context=>{
      if (disposed || ticket!==attempt) return
      ctx=context
      refresh()
    })
  }
  onMounted(mount)
  watch([enabled,()=>props.trackId,height],()=>{cancel();mount()},{flush:'post'})
  watch([dragging,offset],wake)
  watch([()=>palette?.value,()=>props.disabled,()=>props.busy,()=>props.done,()=>props.label,
    ()=>props.idleLabel,()=>props.pendingLabel,()=>props.successLabel,()=>props.fill,()=>props.nativeMark],refresh,{flush:'post'})
  onHide(()=>{paused=true;cancel();stop()})
  onShow(()=>{paused=false;hintAt=Date.now()+4200;refresh()})
  onBeforeUnmount(()=>{disposed=true;stop();ctx=undefined;cache.image=undefined})
  return {canvasId,canvasStyle,painted,touch}
}

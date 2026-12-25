import type { TabLabel } from './native-glass-tab-ink'
// #ifdef APP && VUE3-VAPOR
import { tabInkLayer, type TabLabelBox } from './native-glass-tab-ink'
import { computed, getCurrentInstance, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { systemInsetsKey } from './system-insets'
import { createFrameScheduler } from './frame-scheduler'
import { bindGlass } from './glass-binding'
import { switchFinger, type SwitchFinger } from './glass-switch-model'
import { tabMotion, tabHit, tabHold, tabGrace, type TabBox } from './glass-tab-model'
import { openTrackCanvas, paintTabs, trackLight } from './native-glass-tracks'
// #endif

// The model is controlled by the caller. Only a completed drag or a normal
// click commits a value. A scroll or cancelled press never changes it.
export function useNativeGlassTabs(enabled:()=>boolean, selected:()=>number, count:()=>number,
  vertical:()=>boolean, commit:(index:number)=>void, label:(index:number)=>TabLabel, canvas = true) {
  // #ifdef APP && VUE3-VAPOR
  const owner=getCurrentInstance()!
  const palette=inject(systemInsetsKey,null)
  const dark=computed(()=>palette?.value['--mobile-glass-track']==='#34353b')
  const id='glass-tabs-'+owner.uid
  const itemId=(i:number)=>id+'-'+i
  const labelId=(i:number)=>id+'-label-'+i
  const layer=tabInkLayer()
  const overlay=ref(false)
  const canvasId=id+'-canvas'
  const motion=tabMotion()
  const light=trackLight()
  const fade=ref(0)
  const lens=shallowRef<ReturnType<typeof motion.lens>>(undefined)
  const live=ref(false)
  const style=ref({top:'0px',width:'0px',height:'0px'})
  const frames=createFrameScheduler(render)
  let ctx:CanvasRenderingContext2D | undefined
  let boxes:TabBox[]=[]
  let left=0, top=0, w=0, h=0, above=0, below=0
  let ticket=0, last=0, ignoreUntil=0
  let timer:ReturnType<typeof setTimeout> | undefined
  let finger:SwitchFinger | undefined
  let dragged=false, destination=0
  let animate=false
  type Touch={touches:ArrayLike<SwitchFinger>}
  type Rect={left:number;top:number;width:number;height:number}
  function rect(key:string) {
    const host=uni as unknown as {getElementById?:(key:string)=>{getBoundingClientRect:()=>Rect}|null}
    return host.getElementById?.(key)?.getBoundingClientRect()
  }
  function measure() {
    const root=rect(id)
    if (!root?.width || !root.height) return false
    const items:TabBox[]=[]
    const labels:TabLabelBox[]=[]
    for (let i=0;i<count();i++) {
      const el=rect(itemId(i))
      if (!el?.width || !el.height) return false
      const x=el.left-root.left+el.width/2, y=el.top-root.top+el.height/2
      // Leave wrapped and off-axis groups on the ordinary tap path.
      if (i && (vertical() ? y<=items[i-1].y || Math.abs(x-items[0].x)>el.width/2
        : x<=items[i-1].x || Math.abs(y-items[0].y)>el.height/2)) return false
      items.push({x,y,w:el.width,h:el.height})
      const text=rect(labelId(i)), info=label(i)
      const size=parseFloat(palette?.value[info.sizeToken] || '') || info.size
      if (text?.width && text.height>0 && text.height<size*2 && info.label && (!info.icon || info.glyph)) {
        labels.push({...info,size,x:text.left-root.left+text.width/2,y:text.top-root.top+text.height/2,width:text.width})
      }
    }
    layer.layout(labels.length===items.length?labels:[])
    boxes=items
    left=root.left
    top=root.top
    w=Math.round(root.width)
    h=Math.round(root.height)
    if (!items.length) return false
    const height=Math.max(...items.map(item=>item.h))
    above=Math.round(.3*height+6)
    below=Math.round(1.1*height+8)
    const width=w+32+'px', total=h+above+below+'px'
    if (style.value.width!==width || style.value.height!==total || style.value.top!==-above+'px') {
      style.value={top:-above+'px',width,height:total}
    }
    return !!boxes[selected()]
  }
  function clearTimer() {
    if (timer!==undefined) clearTimeout(timer)
    timer=undefined
  }
  function reset() {
    frames.cancel()
    clearTimer()
    finger=undefined
    light.release()
    motion.stop()
    overlay.value=false
    live.value=false
    layer.layout([])
    fade.value=0
    lens.value=undefined
    last=0
    if (ctx) ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  }
  function mount() {
    const key=++ticket
    reset()
    ctx=undefined
    if (!enabled() || !measure()) return
    motion.sync(boxes[selected()],false)
    if (!canvas) return
    openTrackCanvas(canvasId,owner.proxy,context=>{
      if (key===ticket) ctx=context
    })
  }
  function render() {
    const now=Date.now()
    const dt=last ? Math.min((now-last)/1000,1/30) : 1/60
    last=now
    const running=motion.step(dt,vertical())
    const lit=light.step(!!finger,false,dt)
    const shape=motion.lens()
    if (shape) {
      // Canvas setup is asynchronous and a resized surface can reject a
      // frame. Neither condition may cancel a gesture or freeze the lens.
      let painted:ReturnType<typeof paintTabs>=false
      if (ctx) {
        try {
          painted=paintTabs(ctx,w,h,above,below,shape,palette?.value,light,layer)
        } catch {
          ctx=undefined
        }
      }
      live.value=!painted
      overlay.value=painted==='overlay'
      // GlassLens fades the previous highlight over 140 ms and reverses it on cancel.
      fade.value=!shape.apart ? 1
        : Math.min(1,Math.max(0,fade.value+(shape.leaving?-dt:dt)/.14))
      lens.value=shape
    } else {
      fade.value=0
      overlay.value=false
      live.value=false
      lens.value=undefined
      layer.layout([])
      if (ctx) ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
    }
    if (running || lit) frames.schedule()
    else last=0
  }
  function hit(p:SwitchFinger) {
    return tabHit(boxes,vertical()?p.clientY-top:p.clientX-left,vertical())
  }
  function cancel() {
    if (!finger) return
    clearTimer()
    ignoreUntil=Date.now()+350
    finger=undefined
    light.release()
    motion.release(true)
    frames.schedule()
  }
  function down(event:Touch) {
    if (event.touches.length!==1) return cancel()
    ignoreUntil=0
    if (!enabled()) return
    if (!ctx && canvas) mount()
    if (!measure()) return
    clearTimer()
    if (motion.apart || !motion.active) motion.sync(boxes[selected()],false)
    const p=event.touches[0]
    finger={identifier:p.identifier,clientX:p.clientX,clientY:p.clientY}
    dragged=false
    const point=hit(finger)
    destination=point.index
    animate=bindGlass(id,canvasId,false)!==0
    if (!animate) return
    if (ctx) light.touch(canvasId,1,finger.clientX,finger.clientY)
    if (motion.start(destination!==selected())) {
      timer=setTimeout(()=>{
        motion.move(point.box)
        frames.schedule()
      },tabHold)
    } else frames.schedule()
  }
  function move(event:Touch) {
    if (!finger) return
    const p=switchFinger(event.touches,finger.identifier)
    if (!p || event.touches.length!==1) return cancel()
    const dx=Math.abs(p.clientX-finger.clientX), dy=Math.abs(p.clientY-finger.clientY)
    if (!dragged && Math.max(dx,dy)<4) return
    if (!dragged && (vertical()?dx>dy:dy>dx)) return cancel()
    clearTimer()
    dragged=true
    const point=hit(p)
    destination=point.index
    if (!animate) return
    if (ctx) light.touch(canvasId,1,p.clientX,p.clientY)
    motion.move(point.box)
    frames.schedule()
  }
  function end(event:Touch) {
    if (!finger || switchFinger(event.touches,finger.identifier)) return
    clearTimer()
    finger=undefined
    light.release()
    motion.release(false)
    if (motion.apart) {
      // The native click can arrive after touchend. Withdraw a rejected bud.
      timer=setTimeout(()=>{ motion.release(true); frames.schedule() },tabGrace)
    }
    if (dragged) {
      ignoreUntil=Date.now()+350
      if (destination!==selected()) commit(destination)
      else if (motion.apart) motion.sync(boxes[destination],true)
    }
    frames.schedule()
  }
  onMounted(mount)
  onBeforeUnmount(()=>{ ticket++; reset(); ctx=undefined })
  watch([enabled,count,vertical],mount,{flush:'post'})
  watch(selected,index=>{
    if (!enabled()) return
    if (!measure()) return reset()
    clearTimer()
    const animate=bindGlass(id,canvasId,false)!==0
    motion.sync(boxes[index],animate)
    if (animate) frames.schedule()
    else reset()
  },{flush:'post'})
  return {
    id,canvasId,itemId,labelId,down,move,end,cancel,
    get enabled(){ return enabled() },
    width:()=>rect(id)?.width ?? 0,
    get style(){ return {...style.value,zIndex:overlay.value?1:0,opacity:live.value?0:1} },
    get moving(){ return !!lens.value },
    get liveStyle(){
      const s=lens.value
      if (!live.value || !s) return
      const p=s.strength
      const alpha=1-.85*p
      return {position:'absolute' as const, pointerEvents:'none' as const,
        left:s.x-s.hx+'px', top:s.y-s.hy+'px', width:s.hx*2+'px', height:s.hy*2+'px',
        backgroundColor:dark.value?'rgba(64,64,64,'+alpha+')':'rgba(255,255,255,'+alpha+')',
        borderRadius:'999px',
        boxShadow:'0 '+(19.8*s.unit*(.5+.5*p))+'px '+(30.6*s.unit*(.6+.4*p))+'px rgba(0,0,0,'+(.12*(.55+.45*p)*p)+')'}
    },
    get edgeStyle(){ return { opacity:lens.value?.strength ?? 0 } },
    get trackStyle(){ return enabled()?{position:'relative' as const,overflow:'visible' as const,borderRadius:'24px',
      backgroundColor:dark.value?'#27272a':'rgba(24,32,39,.07)'}:undefined },
    itemStyle(active:boolean) {
      if (!enabled()) return
      // CSS ease-out is cubic-bezier(0,0,.58,1). Reverse the time
      // parameter on cancellation rather than easing toward the other end.
      let low=0, high=1
      const t=fade.value
      if (t>0 && t<1) for (let i=0;i<10;i++) {
        const m=(low+high)/2
        if (m*m*(1.74-.74*m)<t) low=m
        else high=m
      }
      const phase=t===0 || t===1 ? t : (low+high)/2
      const alpha=1-phase*phase*(3-2*phase)
      const color=dark.value?'rgba(64,64,64,'+alpha+')':'rgba(255,255,255,'+alpha+')'
      return {backgroundColor:active?color:'transparent', borderRadius:'22px',borderWidth:'0px',
        boxShadow:'0 0 0 transparent'}
    },
    textStyle(active:boolean,index:number) {
      if (!enabled()) return
      // Only the underlay fallback needs to simulate magnification.
      // Native text stays stationary outside a textured overlay.
      const shape=lens.value, box=boxes[index]
      let overlap=0
      if (!overlay.value && shape && box) {
        const distance=vertical()?Math.abs(shape.y-box.y)/shape.hy:Math.abs(shape.x-box.x)/shape.hx
        overlap=Math.min(1,Math.max(0,(1-distance)*2))*Math.min(1,shape.growth)
      }
      // The highlight fades separately. The selected ink changes on the
      // first drawn frame and returns immediately on cancellation.
      const selected=active && !shape?.traveling
      const color=selected || overlap>.5?(dark.value?'#fff':'#171717'):(dark.value?'#a3a3a3':'#737373')
      return {color, fontWeight:'600' as const, transform:'scale('+(1+.12*overlap*(shape?.strength || 0))+')'}
    },
    tap(index:number){ if (Date.now()>=ignoreUntil) commit(index) },
  }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  // H5 already has GlassLens. Do not create a second renderer.
  const noop=()=>undefined
  return {id:undefined,canvasId:undefined,enabled:false,moving:false,style:undefined,liveStyle:undefined,edgeStyle:undefined,trackStyle:undefined,
    width:()=>0,itemId:noop,labelId:noop,itemStyle:noop,textStyle:noop,tap:commit,down:noop,move:noop,end:noop,cancel:noop}
  // #endif
}

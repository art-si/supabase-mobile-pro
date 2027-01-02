import type { TabLabel } from '../../../utils/glass/native/native-glass-tab-ink'
// #ifdef APP && VUE3-VAPOR
import { tabInkLayer, type TabLabelBox } from '../../../utils/glass/native/native-glass-tab-ink'
import { computed, getCurrentInstance, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { systemInsetsKey } from '../../layout/system-insets'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { switchFinger, type SwitchFinger } from '../../../utils/glass/models/glass-switch-model'
import { tabMotion, tabHit, tabHold, tabGrace, type TabBox } from '../../../utils/glass/models/glass-tab-model'
import { openTrackCanvas, paintTabs, trackLight } from '../../../utils/glass/native/native-glass-tracks'
// #ifdef APP-ANDROID || APP-HARMONY
declare const __MOBILE_TMS_SC__: number[] | null
// #endif
// #ifdef APP-HARMONY
declare const __MOBILE_PRO_SC__: boolean
// #endif
// #endif

// The model is controlled by the caller. Only a completed drag or a normal
// click commits a value. A scroll or cancelled press never changes it.
export function useNativeGlassTabs(enabled:()=>boolean, selected:()=>number, count:()=>number,
  vertical:()=>boolean, commit:(index:number)=>void, label:(index:number)=>TabLabel, canvas = true,
  hybrid:()=>boolean = ()=>false) {
  // #ifdef APP && VUE3-VAPOR
  const owner=getCurrentInstance()!
  const palette=inject(systemInsetsKey,null)
  const displayFamily=()=>palette?.value['--mobile-display-family']
  const dark=computed(()=>palette?.value['--mobile-glass-track']==='#34353b')
  // Match --mobile-tabs-hybrid-* in glass-controls.scss. Static groups
  // retain the same material even when their gesture recognizer is off.
  const face=computed(()=>!hybrid() ? undefined : dark.value
    ? {track:'rgba(38,38,38,0.7)',mark:.34,ink:'#fff'}
    : {track:'rgba(255,255,255,0.7)',mark:.075,ink:'#171717'})
  function highlight(opacity:number) {
    if (face.value) return 'rgba(0,0,0,'+face.value.mark*opacity+')'
    return dark.value?'rgba(64,64,64,'+opacity+')':'rgba(255,255,255,'+opacity+')'
  }
  const id='glass-tabs-'+owner.uid
  const itemId=(i:number)=>id+'-'+i
  const labelId=(i:number)=>id+'-label-'+i
  const layer=tabInkLayer()
  const overlay=ref(false)
  const canvasId=id+'-canvas'
  const motion=tabMotion()
  const light=trackLight()
  const fade=ref(0)
  // A post-flush selection can precede the first animation frame, especially
  // when the surrounding form changes. Keep the resting mark at its origin
  // until the moving lens takes over, then hand it off at the destination.
  const restingIndex=ref<number>()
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
  type LabelStyle={color?:string; fontSize?:string; fontWeight:'500'|'600'; fontFamily?:string; letterSpacing?:string; transform?:string}
  function rect(key:string) {
    const host=uni as unknown as {getElementById?:(key:string)=>{getBoundingClientRect:()=>Rect}|null}
    return host.getElementById?.(key)?.getBoundingClientRect()
  }
  function labelSize(info:TabLabel) {
    return parseFloat(palette?.value[info.sizeToken] || '') || info.size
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
      const size=labelSize(info)
      if (text?.width && text.height>0 && text.height<size*2 && info.label && (!info.icon || info.glyph)) {
        labels.push({...info,size,family:displayFamily(),x:text.left-root.left+text.width/2,y:text.top-root.top+text.height/2,width:text.width})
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
    restingIndex.value=selected()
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
          painted=paintTabs(ctx,w,h,above,below,shape,palette?.value,light,layer,face.value)
        } catch {
          ctx=undefined
        }
      }
      live.value=!painted
      overlay.value=painted==='overlay'
      // The native canvas and the option backgrounds present independently.
      // Restore the destination underneath the last, stationary overlay frames
      // so a late view update cannot leave an empty rail at handoff.
      const index=selected(), box=boxes[index]
      if (overlay.value && box && !shape.traveling && !shape.apart && !shape.leaving &&
          shape.strength<.02 && Math.hypot(shape.x-box.x,shape.y-box.y)<.5) {
        restingIndex.value=index
        fade.value=0
      } else {
        // GlassLens fades the previous highlight over 140 ms and reverses it on cancel.
        fade.value=!shape.apart ? 1
          : Math.min(1,Math.max(0,fade.value+(shape.leaving?-dt:dt)/.14))
      }
      lens.value=shape
    } else {
      // An idle touchend can run before the model watcher. Only a lens that
      // actually appeared has a mark to hand back. An interrupted transition
      // always lands on the current controlled value, never a cached target.
      if (lens.value) {
        const index=selected()
        restingIndex.value=index
        // A second touch can cancel the grace timer before the owner
        // accepts the first change. Start the next spring at the visible mark.
        if (!motion.active && boxes[index]) motion.sync(boxes[index],false)
      }
      fade.value=0
      overlay.value=false
      live.value=false
      lens.value=undefined
      layer.layout([])
      // An immediate clear can beat the native view update and briefly
      // erase both marks. Hide the canvas with the static mark in the same
      // layout pass. beginTrack clears the buffer before its next paint.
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
  function choose(index:number,animated:boolean) {
    // The next frame can run before the controlled form has been laid out.
    // A tap and a released drag must target the same measured option now.
    if (animated && boxes[index] && index!==selected()) {
      clearTimer()
      motion.sync(boxes[index],true)
      frames.schedule()
      // The prop watcher cancels this on acceptance. Roll back a declined
      // request without emitting another change.
      timer=setTimeout(()=>{
        timer=undefined
        const current=selected()
        if (current===index) return
        if (!boxes[current]) return reset()
        motion.sync(boxes[current],true)
        frames.schedule()
      },tabGrace)
    }
    commit(index)
  }
  function end(event:Touch) {
    if (!finger || switchFinger(event.touches,finger.identifier)) return
    clearTimer()
    finger=undefined
    light.release()
    motion.release(false)
    if (dragged) {
      ignoreUntil=Date.now()+350
      if (destination!==selected()) choose(destination,animate)
      else if (animate) motion.sync(boxes[destination],true)
    } else if (motion.apart) {
      // The native click can arrive after touchend. Withdraw a rejected bud.
      timer=setTimeout(()=>{ motion.release(true); frames.schedule() },tabGrace)
    }
    frames.schedule()
  }
  onMounted(mount)
  onBeforeUnmount(()=>{ ticket++; reset(); ctx=undefined })
  watch([enabled,count,vertical,displayFamily],mount,{flush:'post'})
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
    get style(){ return {...style.value,zIndex:overlay.value?1:0,opacity:lens.value && !live.value?1:0} },
    get moving(){ return !!lens.value },
    get liveStyle(){
      const s=lens.value
      if (!live.value || !s) return
      const p=s.strength
      return {position:'absolute' as const, pointerEvents:'none' as const,
        left:s.x-s.hx+'px', top:s.y-s.hy+'px', width:s.hx*2+'px', height:s.hy*2+'px',
        backgroundColor:highlight(1-(face.value?1:.85)*p),
        borderRadius:'999px',
        boxShadow:'0 '+(19.8*s.unit*(.5+.5*p))+'px '+(30.6*s.unit*(.6+.4*p))+'px rgba(0,0,0,'+(.12*(.55+.45*p)*p)+')'}
    },
    get edgeStyle(){ return { opacity:lens.value?.strength ?? 0 } },
    get trackStyle(){ return enabled() || face.value ? {position:'relative' as const,overflow:'visible' as const,borderRadius:'24px',
      backgroundColor:face.value?.track ?? (dark.value?'#27272a':'rgba(24,32,39,.07)')}:undefined },
    itemStyle(active:boolean,index?:number) {
      if (!enabled() && !face.value) return
      const marked=enabled() && index!==undefined && restingIndex.value!==undefined ? index===restingIndex.value : active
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
      return {backgroundColor:marked?highlight(alpha):'transparent', borderRadius:face.value?'999px':'22px',borderWidth:'0px',
        boxShadow:'0 0 0 transparent'}
    },
    textStyle(active:boolean,index:number): LabelStyle | undefined {
      // Keep the native label and the refracted canvas ink on the same type
      // scale. Other tab controls retain their existing component sizes.
      const info=label(index)
      const type:LabelStyle|undefined=info.weight && {fontSize:labelSize(info)+'px',fontWeight:info.weight}
      // #ifdef APP-ANDROID
      // An inline reading size supersedes the default label size. Its em
      // has a different fractional advance even on the same screen.
      const advance=palette?.value[info.sizeToken+'-advance']
      if (type && advance!==undefined) type.letterSpacing=advance
      // #endif
      // #ifdef APP-ANDROID || APP-HARMONY
      if (type && typeof __MOBILE_TMS_SC__ !== 'undefined' && __MOBILE_TMS_SC__) {
        type.fontFamily='TmsSC'+type.fontWeight
      }
      // #endif
      // #ifdef APP-HARMONY
      // ArkUI registers the static faces by family. Keep the family in
      // sync when the selection changes without replacing the text node.
      if (type && typeof __MOBILE_PRO_SC__ !== 'undefined' && __MOBILE_PRO_SC__) {
        type.fontFamily=type.fontWeight==='500'?'ProSC500':'ProSC700'
      }
      // #endif
      const family=displayFamily()
      if (type && family) type.fontFamily=family
      if (!enabled() && !face.value) return type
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
      const color = selected || overlap > .5
        ? palette?.value['--mobile-workspace-ink'] || (dark.value ? '#fff' : '#171717')
        : palette?.value['--mobile-workspace-muted'] || (dark.value ? '#a3a3a3' : '#737373')
      return {color:face.value?.ink ?? color, fontWeight:'600', ...type, transform:'scale('+(1+.12*overlap*(shape?.strength || 0))+')'}
    },
    tap(index:number) {
      if (Date.now()>=ignoreUntil) choose(index,enabled() && !motion.apart && bindGlass(id,canvasId,false)!==0)
    },
  }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  // H5 already has GlassLens. Do not create a second renderer.
  const noop=()=>undefined
  return {id:undefined,canvasId:undefined,enabled:false,moving:false,style:undefined,liveStyle:undefined,edgeStyle:undefined,trackStyle:undefined,
    width:()=>0,itemId:noop,labelId:noop,itemStyle:noop,textStyle:noop,tap:commit,down:noop,move:noop,end:noop,cancel:noop}
  // #endif
}

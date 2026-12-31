// #ifdef MP-WEIXIN
import { getCurrentInstance, inject, onBeforeUnmount, watch } from 'vue'
import { useNativeGlassPress } from './native-glass-press'
import { pressGradient } from '../../../utils/glass/render/glass-press-gradient'
import { systemInsetsKey } from '../../layout/system-insets'
// #endif

// Only WeChat needs an asynchronous scoped selector. Keep the native
// button for accessibility, tap delivery and the surrounding scroll view.
export function useWechatGlassPress(selector:string, enabled:()=>boolean,
  pull:()=>boolean=()=>true, tinted:()=>boolean=()=>false) {
  // #ifdef MP-WEIXIN
  const owner=getCurrentInstance()?.proxy
  const palette=inject(systemInsetsKey,null)
  let width=0, height=0
  const press=useNativeGlassPress(enabled,pull,tinted)
  type Contact=Parameters<typeof press.movePress>[0]
  type Pending={first:Contact['touches'][number]; latest?:Contact}
  let pending:Pending | undefined
  function cancel() {
    pending=undefined
    press.cancelPress()
  }
  function start(event:Contact) {
    if (!owner || !enabled() || event.touches.length!==1) return cancel()
    const request:Pending={first:event.touches[0]}
    pending=request
    uni.createSelectorQuery().in(owner).select(selector).boundingClientRect(result=>{
      if (pending!==request || !enabled()) return
      pending=undefined
      const box=Array.isArray(result) ? result[0] : result
      if (!box?.width || !box.height) return
      width=box.width
      height=box.height
      press.startAt(request.first,{width,height,left:box.left ?? 0,top:box.top ?? 0})
      if (request.latest) press.movePress(request.latest)
    }).exec()
  }
  function move(event:Contact) {
    if (!pending) return press.movePress(event)
    if (event.touches.length!==1 || event.touches[0].identifier!==pending.first.identifier) return cancel()
    pending.latest=event
  }
  function end() {
    pending=undefined
    press.endPress()
  }
  watch(enabled,on=>{ if (!on) pending=undefined })
  onBeforeUnmount(()=>{ pending=undefined })
  return {
    start,move,end,cancel,
    get active(){ return enabled() },
    get style(){
      const frame=press.pressStyle.value
      const light=press.gleam.value
      if (!frame || !light) return
      const focus=light.x.toFixed(1)+'px '+light.y.toFixed(1)+'px'
      const colors=palette?.value
      const {radius,stops}=pressGradient(width,height,light,colors?.['--mobile-glass-track']==='#34353b',
        tinted(),colors?.['--mobile-workspace-accent'] || '')
      return {...frame,opacity:1,transition:'none',
        backgroundImage:'radial-gradient(circle '+radius.toFixed(1)+'px at '+focus+','+stops.join(',')+')'}
    }
  }
  // #endif
  // #ifndef MP-WEIXIN
  return {active:false,style:undefined,start:undefined,move:undefined,end:undefined,cancel:undefined}
  // #endif
}

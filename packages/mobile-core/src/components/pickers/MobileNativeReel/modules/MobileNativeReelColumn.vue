<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { createFrameScheduler } from '../../../../utils/layout/frame-scheduler'
import { REEL, reelDrag, reelIndex, reelIntro, reelRelease, reelRow, reelTap, stepReel } from '../../../../utils/glass/models/glass-reel-model'

const props=defineProps<{ options:readonly string[]; value:number; label:string; bounded?:boolean; dateColumn?:number; introOrder?:number }>()
const emit=defineEmits<{change:[index:number]}>()
const intro=props.introOrder!=null && props.options.length>1 && bindGlass('','',false)!==0
  ? reelIntro(props.value,props.options.length,!props.bounded,props.introOrder) : undefined
const state={x:intro?.from ?? props.value,v:0}
const position=ref(state.x)
const revealed=ref(!intro)
let target=props.value, rate=intro ? REEL.friction : 0, last=0, wait=intro?.wait ?? 0
const frames=createFrameScheduler(render)
onMounted(()=>{ if (wait>0) frames.schedule() })
function interrupt() {
  frames.cancel()
  wait=0
  last=0
  revealed.value=true
}
type Point={clientY:number;identifier:number}
type Contact={touches:ArrayLike<Point>;currentTarget?:object|null}
let drag:{id:number;y:number;mid:number;start:number;moved:number;samples:{y:number;t:number}[]}|undefined
const rows=computed(()=>Array.from({length:9},(_,slot)=>{
  const r=reelRow(position.value,slot,props.options.length,!props.bounded)
  return { label:props.options[r.index], selected:Math.abs(r.y)<REEL.row/2, style:{
    opacity:r.opacity*(.68+.32*Math.max(0,1-Math.abs(r.y)/REEL.row)),
    transform:'translateY('+r.y.toFixed(2)+'px) scale('+r.sx.toFixed(4)+','+r.sy.toFixed(4)+')'
  }}
}))
function index(n:number) { return reelIndex(n,props.options.length,!props.bounded) }
function render() {
  const now=Date.now()
  const dt=last ? (now-last)/1000 : 1/60
  if (wait>0) {
    last=now
    wait-=Math.max(0,Math.min(.05,dt))
    if (wait<=REEL.reveal.turn) revealed.value=true
    frames.schedule()
    return
  }
  const moving=stepReel(state,target,rate,dt)
  last=moving ? now : 0
  if (moving) frames.schedule()
  else {
    state.x=target=index(target)
    state.v=0
  }
  position.value=state.x
}
function settle(to:number, speed=0, glide=0) {
  interrupt()
  target=to
  rate=glide
  state.v=speed
  if (bindGlass('','',false)===0) {
    position.value=state.x=target=index(to)
    state.v=0
  } else frames.schedule()
  // Update the sheet's draft before a quick confirm. Only its owning
  // form can save the result. Closing or cancelling discards the draft.
  if (index(to)!==props.value) emit('change',index(to))
}
function cancel() {
  if (!drag) return
  drag=undefined
  settle(target)
}
function down(e:Contact) {
  if (e.touches.length!==1) return cancel()
  interrupt()
  const el=e.currentTarget as {getBoundingClientRect?:()=>{top:number;height:number}}|undefined
  const bounds=el?.getBoundingClientRect?.()
  const p=e.touches[0]
  drag={id:p.identifier,y:p.clientY,mid:bounds ? bounds.top+bounds.height/2 : p.clientY,
    start:state.x,moved:0,samples:[{y:p.clientY,t:Date.now()}]}
}
function move(e:Contact) {
  if (!drag) return
  if (e.touches.length!==1 || e.touches[0].identifier!==drag.id) return cancel()
  const y=e.touches[0].clientY
  drag.samples.push({y,t:Date.now()})
  if (drag.samples.length>8) drag.samples.shift()
  drag.moved=Math.max(drag.moved,Math.abs(y-drag.y))
  position.value=state.x=reelDrag(drag.start,y-drag.y,props.options.length,!props.bounded)
}
function end() {
  if (!drag) return
  const input=drag
  drag=undefined
  const count=props.options.length
  if (input.moved<4) return settle(reelRelease(input.start+reelTap(input.y-input.mid),0,count,!props.bounded).target)
  const now=Date.now()
  const recent=input.samples.filter(s=>now-s.t<60)
  const a=recent[0], b=recent[recent.length-1]
  const duration=a && b ? (b.t-a.t)/1000 : 0
  const speed=duration>.004 ? (a.y-b.y)/REEL.drag/duration : 0
  const next=reelRelease(state.x,speed,count,!props.bounded)
  settle(next.target,speed,next.rate)
}
function key(e:KeyboardEvent) {
  if (!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return
  e.preventDefault()
  e.stopPropagation()
  const to=e.key==='Home'?0:e.key==='End'?props.options.length-1:target+(e.key==='ArrowUp'?-1:1)
  settle(props.bounded ? index(to) : to)
}
watch([()=>props.value,()=>props.options.length],()=>{
  if (!props.bounded && index(target)===props.value) return
  if (props.bounded && target===props.value) return
  interrupt()
  drag=undefined
  state.v=0
  position.value=state.x=target=props.value
})
onBeforeUnmount(()=>frames.cancel())
</script>
<template>
  <view class="native-drum" role="spinbutton" tabindex="0" :aria-label="label" :aria-valuenow="value"
    :style="intro ? { opacity:revealed ? 1 : 0, transitionDuration:REEL.reveal.duration*1000+'ms', transitionTimingFunction:REEL.reveal.ease } : undefined"
    :class="{ 'native-drum--year': dateColumn===0, 'native-drum--month': dateColumn===1, 'native-drum--day': dateColumn===2 }"
    :aria-valuemin="0" :aria-valuemax="options.length-1" :aria-valuetext="options[value]"
    @touchstart="down" @touchmove.stop.prevent="move" @touchend="end" @touchcancel="cancel" @keydown="key">
    <text v-for="(row,i) in rows" :key="i" class="native-drum__digit"
      :class="{ 'native-drum__digit--selected': row.selected, 'native-drum__digit--year': dateColumn===0, 'native-drum__digit--day': dateColumn===2 }"
      :style="row.style" aria-hidden="true">{{ row.label }}</text>
  </view>
</template>
<style scoped>
.native-drum { flex:1; position:relative; overflow:hidden; height:100%; transition-property:opacity; }
.native-drum--year { flex:64; }
.native-drum--month { flex:54; }
.native-drum--day { flex:44; }
.native-drum__digit {
  position:absolute; top:50%; margin-top:-18px; left:0; right:0; height:36px; line-height:36px;
  color:var(--mobile-workspace-ink,#172033); font-size:18px; font-weight:400; text-align:center; pointer-events:none;
}
.native-drum__digit--selected { font-weight:500; }
.native-drum__digit--year { left:8px; }
.native-drum__digit--day { right:8px; }
</style>

<script setup lang="ts">
import { computed, getCurrentInstance, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { useControlGlass } from '../../../../../stores/appearance/display-settings'
import { systemInsetsKey } from '../../../../../composables/layout/system-insets'
import { createFrameScheduler } from '../../../../../utils/layout/frame-scheduler'
import { bindGlass } from '../../../../../utils/glass/render/glass-binding'
import { switchFinger, type SwitchFinger } from '../../../../../utils/glass/models/glass-switch-model'
import { createTabBarMotion, TAB_BAR, type TabBarFrame } from '../../../../../composables/glass/dock/use-liquid-dock'
import { dockProjection, paintDockFace } from '../../../../../utils/glass/dock/native-dock-face'
import { openTrackCanvas, beginTrack } from '../../../../../utils/glass/native/native-glass-tracks'
import { paintVectorLens } from '../../../../../utils/glass/native/native-glass-vector'
import MobileGlassIcon from '../../../actions/MobileGlassIcon/index.vue'
import MobileGlassRim from '../../../surfaces/MobileGlassRim/index.vue'

const props = defineProps<{ label:string; music?:boolean; liquid?:boolean }>()
const items = props.music
  ? [['Music','MusicNote03','play'], ['Library','Library','book'], ['Saved','Favourite','heart'], ['Profile','User','user']] as const
  : [['Home','Home03','home'], ['Search','Search01','search'], ['Inbox','Mail01','message'], ['Profile','User','user']] as const
const glass = useControlGlass()
const palette = inject(systemInsetsKey, null)
const dark = computed(() => palette?.value['--mobile-glass-track'] === '#34353b')
const active = ref(0)
const owner = getCurrentInstance()!
const id = 'glass-tab-bar-' + owner.uid
const canvasId = id + '-lens'
const height = 62, inset = 8, over = 4
const width = ref(360)
const cell = computed(() => (width.value - inset * 2) / items.length)
const slot = (i:number) => ({ x:inset + (i+.5)*cell.value, w:cell.value + 2*over })
const layout = () => ({ w:width.value, h:height, slots:items.map((_,i) => slot(i)) })
const frame = shallowRef<TabBarFrame>()
const lens = computed(() => {
  const f = frame.value
  const { x, w } = f?.lens ?? slot(active.value)
  const h = (height - 2*over + (f?.lens.grow ?? 0)) * (f?.lens.sy ?? 1)
  return { x, w, h, up:f?.up ?? 0, size:f?.size ?? 0, zoom:1 + TAB_BAR.magnify*(f?.size ?? 0) }
})
const pill = computed(() => {
  const { x, w, h } = lens.value
  return { width:w+'px', height:h+'px', left:(x-w/2)+'px', top:(height-h)/2+'px' }
})
const transform = computed(() => {
  const bar = frame.value?.bar
  return bar ? 'translateX('+bar.x.toFixed(3)+'px) translateY('+bar.y.toFixed(3)+
    'px) scaleX('+bar.sx.toFixed(5)+') scaleY('+bar.sy.toFixed(5)+')' : 'scale(1)'
})
const painted = ref(false)
const cover = computed(() => Math.min(1, lens.value.up / .25))
const restingStyle = computed(() => ({ ...pill.value, opacity:1-lens.value.up }))
const fallbackStyle = computed(() => ({ ...pill.value, opacity:cover.value }))
const canvasStyle = computed(() => ({ width:width.value+24+'px', opacity:painted.value ? cover.value : 0 }))
let ctx:CanvasRenderingContext2D | undefined
let visible = true, revision = 0, last = 0, ignoreUntil = 0
let motion = createTabBarMotion(layout(),0)
const clock = createFrameScheduler(render)
type Touch = { touches:ArrayLike<SwitchFinger>; changedTouches?:ArrayLike<SwitchFinger> }
let finger:SwitchFinger | undefined
let left = 0, top = 0, dragging = false
const host = uni as unknown as {getElementById?:(key:string)=>{
  getBoundingClientRect:()=>{left:number;top:number;width:number}; focus?:()=>void
} | null}

// Measure the untransformed box. Measuring the pulled rail during an
// interrupted release would displace both the finger and the landing tab.
function measure() {
  const box = host.getElementById?.(id)?.getBoundingClientRect()
  if (!box || box.width<=2*inset) return false
  left = box.left
  top = box.top
  if (width.value !== box.width) {
    width.value = box.width
    reset()
  }
  return true
}
function reset() {
  clock.cancel()
  finger = undefined
  frame.value = undefined
  painted.value = false
  motion = createTabBarMotion(layout(),active.value)
}
function mount() {
  if (!visible) return
  const key = ++revision
  reset()
  if (!measure()) void nextTick(() => { if (key===revision) measure() })
  ctx = undefined
  if (glass.value) openTrackCanvas(canvasId,owner.proxy,context => { if (key===revision) ctx=context })
}
function hide() {
  visible = false
  revision++
  ctx = undefined
  reset()
}
onMounted(mount)
onPageHide(hide)
onPageShow(() => { if (!visible) { visible=true; mount() } })
onBeforeUnmount(hide)
watch([glass, () => palette?.value['--mobile-window-width']],mount,{flush:'post'})

function paint(context:CanvasRenderingContext2D) {
  const d = beginTrack(context,width.value+24,height+32,1)
  if (!d) return false
  const f = lens.value
  // paintDockFace includes the business rail's 1px border. The inline
  // example has an inset ring instead, and keeps its 62px content height.
  if (!props.liquid) return paintDockFace(context,width.value,height,{...f,x:f.x-1},
    dark.value ? {page:0x202126,track:0x242426} : {page:0xf1f1f3,track:0xfbfbfb},dark.value)
  const unit = (height-2*over)/80
  const p = f.up
  return paintVectorLens(context,{
    x:(f.x+12)/unit,y:(height/2+16)/unit,hx:f.w/(2*unit),hy:f.h/(2*unit),radius:999,
    stretchX:1,stretchY:1,shiftX:0,bevel:55.8,refract:33.3*p,mag:f.zoom-1,disp:.12*p,
    blurCenter:.35*p,blurEdge:2.2*p,frost:0,rim:.55*p,caustic:.08*p,inner:.1*p,topRefl:.3*p,
    shadowOpacity:.12*p,shadowSoftness:30.6,shadowOffset:19.8,
  },unit*d,dark.value,{
    x:finger ? (finger.clientX-left-f.x)/unit : 0, y:finger ? (finger.clientY-top-height/2)/unit : 0,
    strength:finger ? .3*p : 0,span:.9*f.w/unit,aim:-Math.PI/2,mix:0,
  },d)
}
function render() {
  const now=Date.now()
  const sample=motion.step(Math.max(.001,Math.min(.05,(now-last)/1000)))
  last=now
  const prev=frame.value
  if (sample.moving) clock.schedule()
  // Keep the clock alive during a hold without resubmitting a static
  // Canvas2D display list for every display refresh.
  if (prev && motion.held && painted.value && prev.up===sample.up && prev.size===sample.size &&
      prev.lens.x===sample.lens.x && prev.lens.w===sample.lens.w &&
      prev.lens.grow===sample.lens.grow && prev.lens.sy===sample.lens.sy &&
      prev.bar.x===sample.bar.x && prev.bar.y===sample.bar.y &&
      prev.bar.sx===sample.bar.sx && prev.bar.sy===sample.bar.sy) return
  frame.value=sample.moving ? sample : undefined
  try { painted.value=!!ctx && sample.up>=.002 && paint(ctx) }
  catch { painted.value=false; ctx=undefined }
}
function run() {
  if (!clock.pending) last=Date.now()
  clock.schedule()
}
const local = (p:SwitchFinger) => ({x:p.clientX-left,y:p.clientY-top})
const live = () => visible && glass.value && bindGlass('','',false)!==0
function down(event:Touch) {
  if (event.touches.length!==1) return cancel()
  ignoreUntil=0
  if (!live()) return reset()
  const point=event.touches[0]
  if (!measure() || !motion.press(local(point))) return
  finger={identifier:point.identifier,clientX:point.clientX,clientY:point.clientY}
  dragging=false
  run()
}
function move(event:Touch) {
  if (!finger) return
  const point=switchFinger(event.touches,finger.identifier)
  if (!point || event.touches.length!==1) return cancel()
  const dx=Math.abs(point.clientX-finger.clientX), dy=Math.abs(point.clientY-finger.clientY)
  if (!dragging && dy>8 && dy>dx) return cancel()
  if (dx>=5) dragging=true
  motion.move(local(point))
}
function end(event:Touch) {
  if (!finger || switchFinger(event.touches,finger.identifier)) return
  const point=event.changedTouches && switchFinger(event.changedTouches,finger.identifier)
  if (point) motion.move(local(point))
  active.value=motion.release(true)
  ignoreUntil=Date.now()+500
  finger=undefined
  run()
}
function cancel() {
  if (!finger) return
  finger=undefined
  ignoreUntil=Date.now()+500
  motion.release(false)
  run()
}
function select(i:number, keyboard=false) {
  if (finger || !keyboard && Date.now()<ignoreUntil) return
  active.value=i
  if (!live()) return reset()
  motion.select(i)
  run()
}
function projection(i:number, caption:boolean) {
  const f=lens.value
  if (f.up<.002) return { transform:'scale(1)' }
  return dockProjection(f,slot(i).x-f.x,caption ? 15 : -6,caption ? 11 : 14)
}
function ink(i:number) {
  if (i===active.value && cover.value<1) return dark.value ? '#7ac0ff' : '#0055b3'
  return dark.value ? '#fff' : '#171717'
}
function press(event:KeyboardEvent,i:number) {
  const at = ({ArrowLeft:(i+3)%4, ArrowRight:(i+1)%4, Home:0, End:3, Enter:i, ' ':i} as Record<string,number>)[event.key]
  if (at === undefined) return
  event.preventDefault?.()
  select(at,true)
  host.getElementById?.(id+'-'+at)?.focus?.()
}
</script>

<template>
  <view :id="id" class="bounds">
    <view class="bar" :class="{'bar--dark':dark}" :style="{transform:transform}" role="tablist" :aria-label="label"
      @touchstart="down" @touchmove="move" @touchend="end" @touchcancel="cancel">
      <MobileGlassRim v-if="glass" rail />
      <view class="pill" :class="{'pill--dark':dark}" :style="restingStyle" aria-hidden="true" />
      <canvas v-if="glass" :id="canvasId" type="2d" class="lens" aria-hidden="true" :style="canvasStyle" />
      <view v-if="cover && !painted" class="fallback" :style="fallbackStyle" aria-hidden="true">
        <MobileGlassRim traveling />
      </view>
      <view v-for="(item,i) in items" :id="id+'-'+i" :key="item[0]" role="tab" :aria-selected="active===i"
        :aria-label="item[0]" class="item" :tabindex="active===i ? 0 : -1" @click="select(i)" @keydown="press($event,i)">
        <view :style="projection(i,false)">
          <MobileGlassIcon :name="item[2]" :glyph="item[1]" size="28px" :color="ink(i)" />
        </view>
        <text class="caption" :style="[projection(i,true),{color:ink(i)}]">{{item[0]}}</text>
      </view>
    </view>
  </view>
</template>

<style scoped>
.bounds { width:100%; max-width:360px; height:62px; margin:12px 0; overflow:visible; }
.bar { position:relative; width:100%; height:62px; box-sizing:border-box; padding:4px 8px; border-radius:31px; flex-direction:row; overflow:visible; background-color:rgba(255,255,255,.7); box-shadow:0 4px 14px rgba(0,0,0,.07); }
.bar--dark { background-color:rgba(23,23,23,.7); }
.lens { position:absolute; pointer-events:none; left:-12px; top:-16px; height:94px; }
.pill,.fallback { position:absolute; pointer-events:none; border-radius:999px; }
.pill { background-color:rgba(0,0,0,.075); }
.pill--dark { background-color:rgba(0,0,0,.34); }
.item { flex:1; min-width:44px; height:54px; padding-top:1px; box-sizing:border-box; justify-content:center; align-items:center; border-radius:27px; }
.caption { font-size:10px; font-weight:600; line-height:12px; margin-top:1px; letter-spacing:.1px; }
</style>

<script setup lang="ts">
// #ifdef MP-WEIXIN
import { getCurrentInstance } from 'vue'
// #endif
// #ifdef APP && VUE3-VAPOR
import { useSlots } from 'vue'
import { useNativeSlide } from '../../../composables/glass/controls/native-glass-slide'
// #endif
// #ifdef H5
import { glassRenderer } from '../../../utils/glass/web/render/web-glass-provider'
import { shallowRef, nextTick } from 'vue'
// #endif
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { activateActionKey, preventActionKey } from '../../../utils/forms/action-keyboard'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'
import MobileCheckMark from '../../forms/MobileCheckMark/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
// #endif

const props = withDefaults(defineProps<{ trackId: string; label: string; disabled: boolean; busy: boolean; done?: boolean; idleLabel?: string; readyLabel?: string; pendingLabel?: string; successLabel?: string; size?: 'default' | 'xl'; fill?:boolean; mirror?:boolean; direct?:boolean
  // #ifdef APP && VUE3-VAPOR
  nativeMark?:'stop'|'send'
  // #endif
}>(), {fill:true})
const emit = defineEmits<{ confirm: [] }>()
const glass = useControlGlass()
const filledThumb = computed(() => {
  // #ifdef APP-HARMONY
  return glass.value && props.fill && props.size !== 'xl' && !props.direct
  // #endif
  // #ifndef APP-HARMONY
  return false
  // #endif
})
const asking = ref(false)
const dragging = ref(false)
const offset = ref(0)
const ready = ref(false)
let finger:number | undefined
let origin = 0
let distance = 0
let suppressUntil = 0
let trail: { x:number; at:number }[] = []
// #ifdef MP-WEIXIN
const owner = getCurrentInstance()?.proxy
type Measurement = { point: Point; latest?: Contact }
let pending: Measurement | undefined
onBeforeUnmount(reset)
// #endif

function reset() {
  // #ifdef MP-WEIXIN
  pending = undefined
  // #endif
  finger = undefined
  dragging.value = ready.value = false
  offset.value = 0
}
watch(() => [props.disabled, props.busy, props.done, props.label, props.trackId, props.size], () => {
  asking.value = false
  reset()
})
function confirm() {
  if (!props.disabled && !props.busy && !props.done) emit('confirm')
}
function request() {
  // #ifdef H5
  // A tap while the slider module loads must not open a business confirmation.
  if (props.direct) return
  // #endif
  // #ifdef APP && VUE3-VAPOR
  // A tap anywhere on a direct demo is inert. Only a slide can commit.
  if (props.direct && props.nativeMark) return
  // #endif
  if (!props.disabled && !props.busy && !props.done && Date.now() > suppressUntil) asking.value = true
}
function start(x: number, y?:number, box?: { left: number; width: number }, at = Date.now()) {
  if (props.disabled || props.busy || props.done || asking.value) return
  // #ifdef H5
  box = document.getElementById(props.trackId)?.getBoundingClientRect()
  // #endif
  // #ifdef APP && VUE3-VAPOR
  const native = uni as typeof uni & { getElementById?: (id: string) => { getBoundingClientRect(): { left: number; width: number } } | null }
  box = native.getElementById?.(props.trackId)?.getBoundingClientRect()
  // #endif
  const height = props.size === 'xl' ? 96 : 52
  let reach = height - 4
  // #ifdef APP && VUE3-VAPOR
  if (props.direct && props.nativeMark) reach += 10
  // #endif
  if (!box || box.width < height + 76 || x < box.left || x > box.left + reach) return
  origin = x
  trail = [{ x, at }]
  distance = box.width - height
  dragging.value = true
  // #ifdef APP && VUE3-VAPOR
  if (nativeEnabled()) nativeSlide.touch(x,y)
  // #endif
}
function move(x: number) {
  if (!dragging.value) return
  offset.value = Math.min(distance, Math.max(0, x - origin))
  const at = Date.now()
  trail.push({ x, at })
  while (trail.length > 2 && at - trail[0].at > 80) trail.shift()
  ready.value = offset.value >= distance * .9
  if (Math.abs(x - origin) > 5) suppressUntil = Date.now() + 500
}
function finish(x: number) {
  if (!dragging.value) return
  move(x)
  const elapsed = Date.now() - trail[0].at
  const flick = elapsed > 0 && elapsed <= 160 && (x - trail[0].x) / elapsed >= .6
  const commit = ready.value || (offset.value >= distance / 2 && flick)
  reset()
  if (commit) confirm()
}
type Point = { clientX:number; clientY?:number; identifier?:number }
type Contact = { touches:ArrayLike<Point>; changedTouches:ArrayLike<Point> }
function cancelTouch() {
  if (dragging.value) suppressUntil = Date.now()+500
  reset()
}
function touchStart(e:Contact) {
  if (e.touches.length!==1 || dragging.value) return cancelTouch()
  const point=e.touches[0]
  // #ifdef MP-WEIXIN
  if (!owner || props.disabled || props.busy || props.done || asking.value) return
  // A sheet can move or resize between drags. Only this contact may use its measurement.
  const request: Measurement = { point }
  const at = Date.now()
  pending = request
  uni.createSelectorQuery().in(owner).select('.slide-confirm__track').boundingClientRect(result => {
    if (pending !== request) return
    pending = undefined
    const box = Array.isArray(result) ? result[0] : result
    if (!box?.width || box.left == null || !Number.isFinite(box.left) || !Number.isFinite(box.width)) return
    start(point.clientX, point.clientY, { left: box.left, width: box.width }, at)
    if (!dragging.value) return
    finger = point.identifier
    if (request.latest) touchMove(request.latest)
  }).exec()
  // #endif
  // #ifndef MP-WEIXIN
  start(point.clientX,point.clientY)
  if (dragging.value) finger=point.identifier
  // #endif
}
function touchMove(e:Contact) {
  // #ifdef MP-WEIXIN
  if (pending) {
    if (e.touches.length !== 1 || e.touches[0].identifier !== pending.point.identifier) return cancelTouch()
    pending.latest = e
    return
  }
  // #endif
  if (!dragging.value) return
  if (e.touches.length!==1 || e.touches[0].identifier!==finger) return cancelTouch()
  move(e.touches[0].clientX)
  // Only the explicitly direct demo commits on reaching the end.
  // Business sheets must wait for touchend, including after a full drag.
  if (props.direct && offset.value>=distance) {
    reset()
    confirm()
  }
}
function touchEnd(e:Contact) {
  // #ifdef MP-WEIXIN
  pending = undefined
  // #endif
  if (!dragging.value) return
  if (e.touches.length || e.changedTouches.length!==1 || e.changedTouches[0].identifier!==finger) return cancelTouch()
  finish(e.changedTouches[0].clientX)
}
const enhanced = ref(false)
const trackStyle=ref<Record<string,string>>()
// #ifdef APP && VUE3-VAPOR
const slots=useSlots()
const nativeEnabled=()=>{
  if (props.direct && props.size==='xl' && props.nativeMark) return glass.value
  // #ifdef APP-HARMONY
  return filledThumb.value && !slots.icon
  // #endif
  // #ifndef APP-HARMONY
  return glass.value && !slots.icon
  // #endif
}
const nativeSlide=useNativeSlide(props,nativeEnabled,dragging,offset,cancelTouch)
const {canvasId,canvasStyle,painted}=nativeSlide
watch(painted,active=>{ trackStyle.value=active ? { backgroundColor:'transparent',boxShadow:'none' } : undefined })
// #endif
// #ifdef H5
const instruction = computed(()=>props.idleLabel || '滑动'+props.label)
const statusText = ref('')
const slideState = computed(()=>props.done ? 'success' : props.busy ? 'pending' : 'idle')
const contrast = window.matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce), (prefers-contrast: more)')
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
// Direct sliders keep their keyboard steps and drag handling in still mode.
// Form buttons retain their separate confirmation and release-only behaviour.
const allowLens = ref(!contrast.matches)
const still = ref(motion.matches)
const mediaChanged = () => {
  allowLens.value = !contrast.matches
  still.value = motion.matches
  lens?.update(false)
}
let disposed = false
type SlideMount = Awaited<ReturnType<typeof glassRenderer.slide>>
const mount = shallowRef<SlideMount>()
let lens:ReturnType<SlideMount>
onMounted(() => {
  contrast.addEventListener?.('change',mediaChanged)
  motion.addEventListener?.('change',mediaChanged)
  glassRenderer.slide().then(renderer=>{ if(!disposed) mount.value=renderer }).catch(()=>{ /* Keep the platform control. */ })
})
onBeforeUnmount(()=>{
  disposed=true
  contrast.removeEventListener?.('change',mediaChanged)
  motion.removeEventListener?.('change',mediaChanged)
})
watch([mount,glass,allowLens,still,()=>props.direct],()=>{
  enhanced.value = !!mount.value && glass.value && allowLens.value && (!!props.direct || !still.value)
})
watch([slideState,()=>props.disabled,()=>props.label],([state],previous)=>{
  if(state==='success') statusText.value=props.successLabel || '已提交'
  if(state==='pending') statusText.value=props.pendingLabel || '正在提交…'
  lens?.update(state==='idle' && !!previous && previous[0]!=='idle')
},{immediate:true,flush:'post'})
function pointerDown(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return
  start(e.clientX)
  if (dragging.value) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function pointerMove(e: PointerEvent) { if (e.pointerType === 'mouse') move(e.clientX) }
function pointerUp(e: PointerEvent) { if (e.pointerType === 'mouse') finish(e.clientX) }
const mounted = ref(false)
onMounted(()=>{mounted.value=true})
watch([mounted,enhanced,()=>props.trackId],([readyToBind,active],_,cleanup)=>{
  if (!readyToBind) return
  const track=document.getElementById(props.trackId)
  if (!track) return
  const events = new AbortController()
  const options = {signal:events.signal}
  cleanup(()=>{events.abort();lens?.remove();lens=undefined;reset()})
  if (active && mount.value) {
    lens=mount.value(track,{
      get state(){return slideState.value},
      get disabled(){return props.disabled && slideState.value==='idle'},
      get fill(){return props.fill!==false},
      get mirror(){return !!props.mirror},
      get releaseOnly(){return !props.direct},
      run(){
        confirm()
        // The parent owns persistence. Unlock if validation refused the action.
        nextTick(()=>{if(slideState.value==='idle')lens?.update(true)})
      }
    })
    if (!lens) { enhanced.value=false;return }
    if (!props.direct) {
      let x=0
      track.addEventListener('pointerdown',e=>{x=e.clientX},options)
      track.addEventListener('pointermove',e=>{
        if(e.buttons && Math.abs(e.clientX-x)>5)suppressUntil=Date.now()+500
      },options)
      track.addEventListener('click',request,options)
      track.addEventListener('keydown',preventActionKey,options)
      track.addEventListener('keyup',e=>activateActionKey(e,request),options)
    }
  } else {
    track.addEventListener('pointerdown',pointerDown,options)
    track.addEventListener('pointermove',pointerMove,options)
    track.addEventListener('pointerup',pointerUp,options)
    track.addEventListener('pointercancel',reset,options)
  }
},{flush:'post'})
// #endif
</script>

<template>
  <view class="slide-confirm">
    <!-- #ifdef H5 -->
    <view v-if="enhanced" :id="trackId" class="slide-confirm__track slide-lens"
      :class="{'slide-lens--xl':size==='xl','slide-lens--bare':fill===false}"
      data-glass-host="slide" :data-state="slideState" :role="direct?'slider':'button'"
      :aria-label="label" :tabindex="disabled || busy || done ? -1 : 0"
      :aria-disabled="disabled || busy || done" :aria-busy="busy"
      :aria-valuemin="direct?0:undefined" :aria-valuemax="direct?100:undefined"
      :aria-valuetext="slideState==='idle'?undefined:statusText">
      <span data-glass-slide="track" aria-hidden="true">
        <span data-glass-slide="bed" />
        <span data-glass-slide="done" />
        <span data-glass-slide="status"><span :key="statusText">{{statusText}}</span></span>
      </span>
      <span data-glass-slide="label" aria-hidden="true">
        <span class="slide-lens__text">
          <span>{{instruction}}</span>
          <span data-glass-slide="band" :style="{mask:'linear-gradient(90deg,#0000,#000,#0000) center / '+(4*instruction.length)+'px 100% no-repeat'}"><span>{{instruction}}</span></span>
        </span>
      </span>
      <span data-glass-slide="fill" aria-hidden="true"><span data-glass-slide="copy">{{instruction}}</span></span>
      <span data-glass-slide="thumb" aria-hidden="true">
        <span data-glass-slide="disc" />
        <span data-glass-slide="mark"><span data-glass-slide="glyph">
          <slot name="icon"><svg viewBox="0 0 24 24" stroke-width="2.25"><path data-glass-slide="ink" d="M9.5 5.5L16 12L9.5 18.5"/></svg></slot>
        </span></span>
        <span data-glass-slide="spinner"><svg viewBox="0 0 24 24" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-6.22-8.56"/></svg></span>
        <span data-glass-slide="check"><svg viewBox="0 0 24 24" stroke-width="2.25"><path d="M4.5 12.75L10.5 18.75L19.5 5.25"/></svg></span>
      </span>
    </view>
    <!-- #endif -->
    <view v-if="!enhanced" :id="trackId" class="slide-confirm__track"
      :style="trackStyle"
      :class="{
      'slide-confirm__track--glass': glass, 'slide-confirm__track--xl': size === 'xl', 'slide-confirm__track--result': busy || done, 'slide-confirm__track--disabled': disabled && !busy && !done,
      'slide-confirm__track--ready': ready || done, 'slide-confirm__track--dragging': dragging
    }" :data-slide-offset="offset" :data-mirror="mirror || undefined" role="button" :aria-label="label" :tabindex="disabled ? -1 : 0" :aria-disabled="disabled" :aria-busy="busy"
      @click="request" @keydown="preventActionKey" @keyup="activateActionKey($event, request)"
      @touchstart="touchStart" @touchmove="touchMove" @touchend="touchEnd" @touchcancel="cancelTouch"
    >
      <!-- #ifdef APP && VUE3-VAPOR -->
      <canvas v-if="nativeEnabled()" :id="canvasId" type="2d" class="slide-confirm__canvas" :style="canvasStyle" aria-hidden="true" />
      <template v-if="!painted">
      <!-- #endif -->
      <view v-if="glass && fill !== false && !done && !busy" class="slide-confirm__fill" :class="{ 'slide-confirm__fill--xl': size === 'xl' }" :style="{ width: (offset + (size === 'xl' ? 48 : 26)) + 'px', opacity: Math.min(1, offset / 6) }" />
      <text class="slide-confirm__label" :class="{ 'slide-confirm__label--glass': glass && size !== 'xl', 'slide-confirm__label--xl': size === 'xl', 'slide-confirm__label--hint': size === 'xl' && glass && !ready && !done && !busy, 'slide-confirm__label--result': size === 'xl' && (busy || done) }">{{ done ? successLabel || '已提交' : busy ? pendingLabel || '正在提交…' : ready ? readyLabel || '松开确认' : idleLabel || '滑动' + label }}</text>
      <view v-if="size === 'xl' && (busy || done)" class="slide-confirm__result" :class="{'slide-confirm__result--done': done}" aria-hidden="true">
        <MobileCheckMark v-if="done" size="32px" color="#ffffff" />
        <view v-else class="slide-confirm__spinner" />
      </view>
      <view v-if="!busy && !done" class="slide-confirm__thumb" :class="{
        'slide-confirm__thumb--xl': size === 'xl', 'slide-confirm__thumb--glass': glass, 'slide-confirm__thumb--held': glass && dragging,
        'slide-confirm__thumb--filled': filledThumb
      }" :style="{ transform: 'translateX(' + offset + 'px)' }" aria-hidden="true">
        <!-- #ifdef APP && VUE3-VAPOR -->
        <MobileGlassRim v-if="glass" field action frost />
        <!-- #endif -->
        <!-- Keep the original touch target mounted through the release event. -->
        <slot name="icon">
        <!-- #ifdef APP-HARMONY -->
        <view v-if="filledThumb">
          <MobileCheckMark v-if="ready" size="22px" color="#ffffff" />
          <MobileIcon v-else name="chevron" size="20px" tone="on-accent" />
        </view>
        <template v-else>
        <!-- #endif -->
        <view v-show="ready"><MobileCheckMark size="26px" color="#163a39" /></view>
        <view v-show="!ready"><MobileIcon :name="size === 'xl' ? 'chevron' : 'arrow-right'" :size="size === 'xl' ? '26px' : '22px'" color="#163a39" /></view>
        <!-- #ifdef APP-HARMONY -->
        </template>
        <!-- #endif -->
        </slot>
      </view>
      <!-- #ifdef APP && VUE3-VAPOR -->
      </template>
      <!-- #endif -->
    </view>
    <MobileConfirmDialog v-model="asking" :title="label + '？'" message="请核对本次填写的信息，确认后提交。"
      :destructive="false" confirm-text="确定提交" cancel-text="返回检查" :confirm-disabled="disabled" @confirm="confirm" />
  </view>
</template>

<style scoped>
.slide-confirm { min-width: 0; }
/* #ifdef APP && VUE3-VAPOR */
.slide-confirm__canvas { position:absolute; pointer-events:none; }
/* #endif */
.slide-confirm__track {
  position: relative; display: flex; align-items: center; justify-content: center;
  min-height: 52px; border-radius: 26px; background-color: var(--mobile-workspace-accent, #127464);
}
.slide-confirm__track--disabled { opacity: .52; }
.slide-confirm__label { margin: 0 46px; color: var(--mobile-workspace-on-accent, #fff); font-size: var(--mobile-type-label, 14px); font-weight: 650; text-align: center; }
.slide-confirm__thumb { position: absolute; left: 4px; top: 4px; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border-radius: 22px; background-color: #fff; }
.slide-confirm__track--glass { box-shadow: 0 3px 9px rgba(0,0,0,.13); }
/* #ifdef APP && VUE3-VAPOR */
.slide-confirm__track--glass { background-color:rgba(126,126,136,.15); box-shadow:0 0 0 transparent; }
.slide-confirm__thumb--glass { box-shadow:0 3px 8px rgba(20,26,40,.18); }
.slide-confirm__thumb--held { background-color:rgba(255,255,255,.82); }
.slide-confirm__thumb--filled { background-color:var(--mobile-workspace-accent,#127464); }
.slide-confirm__label--glass { color:var(--mobile-workspace-ink,#172033); }
/* #endif */
.slide-confirm__fill { position:absolute; top:0; left:0; height:52px; background-color:rgba(0,0,0,.18); border-top-left-radius:26px; border-bottom-left-radius:26px; }
/* #ifdef H5 */
.slide-confirm__track { cursor: pointer; touch-action: pan-y; user-select: none; }
.slide-confirm__thumb, .slide-confirm__label { pointer-events: none; }
.slide-confirm__track:not([data-touched]):focus-visible { outline: 2px solid var(--mobile-workspace-accent); outline-offset: 3px; }
.slide-confirm__track[data-touched]:focus-visible { outline:none; }
.slide-confirm__track--glass:not(.slide-confirm__track--dragging) .slide-confirm__fill { transition:width .34s cubic-bezier(.23,1.05,.36,1),opacity .28s; }
@media (prefers-reduced-motion:no-preference) {
  .slide-confirm__track--glass:not(.slide-confirm__track--ready,.slide-confirm__track--disabled) .slide-confirm__label {
    mask-image:linear-gradient(105deg,#0009 35%,#000 50%,#0009 65%);
    mask-size:300% 100%;
    animation:glass-shimmer 2s linear infinite;
  }
  @keyframes glass-shimmer { from { mask-position:100% 0; } to { mask-position:0 0; } }
}
.slide-confirm__track--glass { background-image: linear-gradient(170deg,#ffffff2b,transparent 52%); box-shadow: inset 0 2px 4px #0002, inset 0 -1px 2px #ffffff70; }
.slide-confirm__track--glass .slide-confirm__thumb { box-shadow: inset 0 1px 2px #fff, 0 2px 6px #0002; background: linear-gradient(155deg,white,#ffffffd9); }
.slide-confirm__track--dragging:not(.slide-confirm__track--ready) .slide-confirm__label { opacity: .45; }
@media (prefers-reduced-motion: no-preference) {
  .slide-confirm__track:not(.slide-confirm__track--dragging) .slide-confirm__thumb { transition: transform 300ms cubic-bezier(.2,.95,.35,1.08); }
  .slide-confirm__track--dragging .slide-confirm__thumb { scale: 1.08; }
  @media not ((prefers-reduced-transparency: reduce) or (prefers-contrast: more) or (forced-colors: active)) {
    .slide-confirm__track--glass.slide-confirm__track--dragging .slide-confirm__thumb {
      background: radial-gradient(ellipse at 48% 40%, #ffffffd9 44%, #ffffffa6 63%, white 73%);
      box-shadow: inset 0 1px 2px white, inset 0 -2px 3px #fff9, 0 5px 10px #0003;
    }
  }
}
/* #endif */
.slide-confirm__track.slide-confirm__track--xl {
  min-height:96px;
  border-radius:48px;
  background-color:var(--lens-track,#e4e4e7);
  background-image:none;
  box-shadow:none;
}
.slide-confirm__thumb.slide-confirm__thumb--xl { width:88px; height:88px; border-radius:44px; }
.slide-confirm__label.slide-confirm__label--xl {
  font-size:20px;
  margin:0;
  margin-left:96px;
  color:var(--mobile-workspace-ink,#171717);
}
/* #ifdef APP && VUE3-VAPOR */
.slide-confirm__label.slide-confirm__label--xl { line-height:1.25; font-weight:500; color:var(--mobile-workspace-muted, #737373); }
.slide-confirm__label.slide-confirm__label--hint { color:#a1a1a1; }
/* #endif */
.slide-confirm__fill.slide-confirm__fill--xl {
  height:88px; top:4px; left:4px; border-radius:44px 0 0 44px; background-color:#3291ff;
}
.slide-confirm__track--xl.slide-confirm__track--result { background-color:transparent; justify-content:flex-end; }
.slide-confirm__label.slide-confirm__label--xl.slide-confirm__label--result { margin-left:0; margin-right:108px; }
.slide-confirm__result {
  position:absolute; right:4px; top:4px; width:88px; height:88px; border-radius:44px;
  display:flex; align-items:center; justify-content:center; background-color:var(--mobile-workspace-surface,#fff);
}
.slide-confirm__result--done { background-color:#3291ff; }
.slide-confirm__spinner { width:27px; height:27px; border-radius:16px; border:4px solid var(--mobile-workspace-ink,#171717); border-bottom-color:transparent; }
/* #ifdef H5 */
.slide-confirm__track--xl .slide-confirm__label { font-weight:500; }
.slide-confirm__track--xl.slide-confirm__track--result .slide-confirm__label { mask-image:none; animation:none; }
.slide-confirm__result { box-shadow:inset 0 2px 4px #0002,inset 0 -2px 3px #fffa,0 9px 20px #0001; }
@media (prefers-reduced-motion:no-preference) {
  .slide-confirm__spinner { animation:slide-confirm-spin .8s linear infinite; }
}
@keyframes slide-confirm-spin { to { transform:rotate(360deg); } }
/* #endif */
/* #ifdef H5 */
.slide-confirm__track.slide-lens {
  --height:52px; --glyph:20px; --base:rgb(0 0 0 / 6%); --dim:#a1a1a1; --lit:black; --ink:#171717;
  position:relative; isolation:isolate; display:block; width:100%; height:var(--height); min-height:0; border-radius:999px;
  background:transparent; box-shadow:none; font-weight:500; font-size:15px; line-height:1.5;
  color:var(--ink); white-space:nowrap; cursor:grab;
  /* Keep the vertical shadow. The wide lens canvas must never widen the page. */
  overflow-x:clip; overflow-y:visible; overflow-clip-margin:var(--slide-bleed,12px); -webkit-tap-highlight-color:transparent;
}
.slide-confirm__track.slide-lens--xl { --height:96px; --glyph:32px; font-size:20px; }
.mobile-appearance-dark .slide-confirm__track.slide-lens { --base:rgb(255 255 255 / 10%); --dim:#737373; --lit:white; --ink:white; }
.slide-lens[data-state="idle"][aria-disabled="true"] { opacity:.4; cursor:not-allowed; }
.slide-lens span { box-sizing:border-box; pointer-events:none; }
.slide-lens svg { width:var(--glyph); height:var(--glyph); fill:none; stroke:currentColor; stroke-linecap:round; stroke-linejoin:round; }
.slide-lens [data-glass-slide="track"] { position:absolute; inset:0; }
.slide-lens [data-glass-slide="bed"] { position:absolute; inset:-8px 0; border-radius:999px; background:var(--base); clip-path:inset(8px 0 round 999px); }
.slide-lens [data-glass-slide="done"],.slide-lens [data-glass-slide="fill"] {
  position:absolute; border-radius:999px; background:var(--mobile-workspace-accent,#3291ff); color:var(--mobile-workspace-on-accent,#fff);
}
.slide-lens [data-glass-slide="done"] { inset:0; opacity:0; }
.slide-lens [data-glass-slide="status"] { position:absolute; top:0; right:100%; display:flex; align-items:center; height:100%; padding-right:12px; opacity:0; }
.slide-lens [data-glass-slide="label"],.slide-lens [data-glass-slide="copy"] {
  position:absolute; display:flex; align-items:center; justify-content:center; overflow:hidden; padding:0 8px;
}
.slide-lens [data-glass-slide="label"] { inset:0 0 0 var(--height); }
.slide-lens__text { position:relative; color:var(--dim); }
.slide-lens [data-glass-slide="band"] { position:absolute; inset:0; color:var(--lit); transform:translateX(-75%); }
.slide-lens [data-glass-slide="band"] > span { position:absolute; inset:0; transform:translateX(75%); }
.slide-lens [data-glass-slide="fill"] { top:-4px; left:4px; overflow:hidden; height:calc(var(--height) + 8px); width:calc(var(--height) - 8px); clip-path:inset(8px 0 round 999px); }
.slide-lens [data-glass-slide="copy"] { top:4px; left:calc(var(--height) - 4px); height:var(--height); }
.slide-lens [data-glass-slide="thumb"] {
  position:absolute; top:4px; left:4px; z-index:40; display:flex; align-items:center; justify-content:center;
  width:calc(var(--height) - 8px); height:calc(var(--height) - 8px); color:#171717; transition:color .15s;
}
.slide-lens[data-glass-moving][data-state="idle"][data-glass-tone="dark"]:not([data-glass-traveling]) [data-glass-slide="thumb"] { color:white; }
.slide-lens[data-glass-traveling] [data-glass-slide="thumb"] { color:var(--glass-slide-ink); }
.slide-lens--bare[data-glass-traveling] [data-glass-slide="thumb"] { color:var(--ink); }
.slide-lens [data-glass-slide="disc"] { position:absolute; inset:0; border-radius:50%; background:white; box-shadow:0 1px 2px #0002,0 3px 8px #0002; }
.slide-lens[data-glass-moving] [data-glass-slide="disc"] { opacity:0; }
.slide-lens [data-glass-slide="mark"],.slide-lens [data-glass-slide="glyph"] { position:relative;display:flex; }
.slide-lens [data-glass-slide="spinner"],.slide-lens [data-glass-slide="check"] { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; opacity:0; }
.slide-lens [data-glass-slide="check"] { color:var(--glass-slide-ink); }
.slide-lens [data-glass-slide="spinner"] svg { animation:slide-busy .8s linear infinite; }
@keyframes slide-busy { to {transform:rotate(360deg)} }
@media (prefers-reduced-motion:reduce) {
  .slide-lens [data-glass-slide="spinner"] svg { animation:slide-breathe 1.6s ease-in-out infinite; }
}
@keyframes slide-breathe { 50% { opacity:.35; } }
/* #endif */
</style>

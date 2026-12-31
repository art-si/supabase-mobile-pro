<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGlassToasts, type GlassNotice } from '../../../../composables/glass/glass-toasts'
// #ifdef H5
import { bindToastRegion } from '../../../../utils/glass/web/controls/web-glass-toast'
import { watch, watchPostEffect } from 'vue'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
// #ifdef H5
// bilalgursen/liquid-glass, GlassToast TypeIcon (MIT, see vendor/liquid-glass).
const marks = {
  success:'M8 12.5l2.75 2.75L16 9.5', info:'M12 11v5.5M12 7.75v.01',
  warning:'M12 10.5v3.75M12 16.9v.01', error:'M9 9l6 6M15 9l-6 6',
  loading:'M21 12a9 9 0 0 0-9-9'
}
// #endif
const message = defineModel<string>({ required:true })
const props = defineProps<GlassNotice & {
  side?:'bottom'|'top'; align?:'center'|'end'; title?:string; lessLabel?:string; clearLabel?:string
}>()
const emit = defineEmits<{ action:[text:string] }>()
const glass = useControlGlass()
const { cards, listed, hold, dismiss } = useGlassToasts(message, props)
const clearing = ref(false)
function focusClear(event:Event) {
  // #ifdef H5
  if (!(event.target instanceof Element && event.target.matches(':focus-visible'))) return
  // #endif
  clearing.value = true
}
const drag = ref({ id:0, x:0, y:0 })
let startX = 0
let startY = 0
let last = 0
let time = 0
let speed = 0
let axis = ''
let moved = false
function begin(id:number, x:number, y:number) {
  startX = x
  startY = y
  moved = false
  last = speed = 0
  time = Date.now()
  axis = ''
  drag.value = { id, x:0, y:0 }
  hold('touch',true)
}
function move(x:number,y:number) {
  if (!drag.value.id) return
  const dx = x - startX
  const dy = y - startY
  if (!axis && Math.hypot(dx,dy) < 8) return
  moved = true
  if (!axis) axis = Math.abs(dx)>Math.abs(dy) ? 'x' : 'y'
  if (axis === 'x' && props.align !== 'end') return
  const distance = axis === 'x' ? dx : props.side === 'bottom' ? dy : -dy
  const now = Date.now()
  speed = (distance-last) / Math.max(1,now-time)
  last = distance
  time = now
  // Opposite directions stretch and return, never dismiss the notice.
  const offset = distance >= 0 ? distance : -4 * Math.log1p(-distance/4)
  drag.value.x = axis === 'x' ? offset : 0
  drag.value.y = axis === 'y' ? (props.side === 'bottom' ? offset : -offset) : 0
}
function finish(cancel = false) {
  const id = drag.value.id
  drag.value = { id:0, x:0, y:0 }
  if (!cancel && id && (last >= 40 || (last > 8 && speed >= .3))) dismiss(id)
  hold('touch',false)
}
function pointerDown(id:number, event:PointerEvent) {
  // #ifdef H5
  if (event.pointerType === 'touch' || event.button !== 0) return
  const target = document.elementFromPoint(event.clientX,event.clientY)
  const card = target?.closest<HTMLElement>('[data-toast-id]')
  if (!card || target?.closest('.mobile-action')) return
  begin(id,event.clientX,event.clientY)
  card.setPointerCapture(event.pointerId)
  // #endif
}
function pointerMove(event:PointerEvent) {
  if (event.pointerType !== 'touch') move(event.clientX,event.clientY)
}
function pointerUp(event:PointerEvent, cancel:boolean) {
  if (event.pointerType !== 'touch') finish(cancel)
}
function expand() {
  if (!moved && cards.value.length > 1) listed.value = true
  moved = false
}
function act(id:number, text:string) { moved = true; dismiss(id); emit('action',text) }
function fold() { listed.value = false; clearing.value = false }

// These sizes follow GlassToaster's bottom-origin placement (MIT). Observe
// the content, never the animated host, so wrapped copy cannot feed back.
const heights = ref<number[]>([])
const leaving = ref(false)
const sizes = computed(() => cards.value.map((item,i) => heights.value[i] || (item.description ? 70.5 : 56)))
const head = computed(() => listed.value ? 54 : 0)
const stackHeight = computed(() => !cards.value.length ? 0 : listed.value
  ? head.value + sizes.value.reduce((sum,h) => sum+h+10,-10)
  : sizes.value[0] + 10*(cards.value.length-1))
function placement(id:number, i:number) {
  const active = drag.value.id === id
  const y = listed.value ? head.value + sizes.value.slice(0,i).reduce((sum,h) => sum+h+10,0) : i*10
  const scale = listed.value ? 1 : 1-i*.05
  const h = listed.value ? sizes.value[i] : sizes.value[0]
  return { height:h+'px', zIndex:100-i,
    transform:'translate('+ (active ? drag.value.x : 0) +'px,'+(y+(active ? drag.value.y : 0))+'px) scale('+scale+')' }
}
// #ifdef H5
const region = ref<ElementTarget>()
let keyboard:ReturnType<typeof bindToastRegion> | undefined
watch(cards, items => keyboard?.beforeChange(items.map(item => item.id)))
watch(() => cards.value.length,(count,previous,cleanup) => {
  leaving.value = !count && !!previous && glass.value && !matchMedia('(prefers-reduced-motion:reduce)').matches
  if (!leaving.value) return
  const timer = setTimeout(() => { leaving.value = false },170)
  cleanup(() => clearTimeout(timer))
})
watch(region,(target,_,cleanup) => {
  const root = elementOf(target)
  if (!root) return
  keyboard = bindToastRegion(root,hold,dismiss,() => { listed.value = cards.value.length > 1 })
  cleanup(() => {
    keyboard?.dispose()
    keyboard = undefined
  })
},{flush:'post'})
watchPostEffect(cleanup => {
  const count = cards.value.length
  const root = elementOf(region.value)
  if (!count || !root) return
  const bodies = Array.from(root.querySelectorAll<HTMLElement>('.glass-toast:not(.notice-leave-active) > .glass-toast__body'))
  const measure = () => {
    const values = bodies.map(el => parseFloat(getComputedStyle(el).height) + 2)
    if (values.every(h => h > 0) && values.some((h,i) => h !== heights.value[i])) heights.value = values
  }
  measure()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(measure)
  bodies.forEach(el => observer.observe(el))
  cleanup(() => observer.disconnect())
})
// #endif
function focus() {
  // #ifdef H5
  hold('focus',true)
  if (cards.value.length > 1 && document.activeElement?.matches(':focus-visible')) listed.value = true
  // #endif
}
function hover(e:PointerEvent, entered:boolean) {
  if (e.pointerType === 'mouse') hold('mouse',entered)
}
</script>
<template>
  <view v-if="cards.length || leaving" ref="region" class="glass-toaster" data-drawer-no-drag=""
    :class="{ 'glass-toaster--bottom':side==='bottom', 'glass-toaster--end':align==='end' }"
    :style="{ height:stackHeight+'px' }" :data-listed="listed ? 'true' : undefined"
    @pointerenter="hover($event,true)" @pointerleave="hover($event,false)"
    @focusin="focus" @focusout="hold('focus',false)">
    <view v-if="listed" class="glass-toaster__head">
      <text class="glass-toaster__title">{{ title }}</text>
      <MobileAction class="glass-toaster__pill" :aria-label="lessLabel || '收起'" glass-material="clear"
        :glass-tint="1" :glass-pull="false" @click="fold">
        <!-- #ifdef H5 -->
        <svg v-if="clearing" aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path :d="side==='bottom'?'M6 9l6 6 6-6':'M6 15l6-6 6 6'"/>
        </svg>
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <MobileIcon v-if="clearing" :name="side==='bottom'?'chevron-down':'chevron-up'" size="12px" />
        <!-- #endif -->
        <text v-else>{{ lessLabel || '收起' }}</text>
      </MobileAction>
      <MobileAction class="glass-toaster__pill" :aria-label="clearLabel || '全部清除'" glass-material="clear"
        :glass-tint="1" :glass-pull="false"
        @mouseenter="clearing=true" @mouseleave="clearing=false" @focus="focusClear" @blur="clearing=false"
        @click="fold(); dismiss()">
        <text v-if="clearing">{{ clearLabel || '全部清除' }}</text>
        <!-- #ifdef H5 -->
        <svg v-else aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
          <path d="M6 6l12 12M18 6L6 18"/>
        </svg>
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <MobileIcon v-else name="close" size="12px" />
        <!-- #endif -->
      </MobileAction>
    </view>
    <!-- #ifdef H5 -->
    <TransitionGroup name="notice" :duration="{enter:0,leave:150}">
    <!-- #endif -->
    <view v-for="(card,i) in cards" :key="card.id" class="glass-toast"
      :class="{ 'glass-toast--lit':glass, 'glass-toast--behind':i>0 && !listed, 'glass-toast--drag':card.id===drag.id }"
      :style="placement(card.id,i)" :data-front="i===0 ? 'true' : undefined"
      :role="card.kind==='error'?'alert':'status'" :aria-live="card.kind==='error'?'assertive':'polite'"
      :aria-hidden="i>0 && !listed" :inert="i>0 && !listed ? true : undefined"
      :data-toast-id="card.id" tabindex="-1"
      @pointerdown="pointerDown(card.id,$event)" @pointermove="pointerMove" @pointerup="pointerUp($event,false)" @pointercancel="pointerUp($event,true)"
      @touchstart="$event.touches.length===1 ? begin(card.id,$event.touches[0].clientX,$event.touches[0].clientY) : finish(true)"
      @touchmove="$event.touches.length===1 && move($event.touches[0].clientX,$event.touches[0].clientY)" @touchcancel="finish(true)" @touchend="finish()">
      <view class="glass-toast__body" :class="{ 'glass-toast__covered': i>0 && !listed }" @click="expand">
        <slot name="icon" :text="card.text">
          <view v-if="card.kind" class="glass-toast__icon" :class="'glass-toast__icon--'+card.kind">
            <!-- #ifdef H5 -->
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path v-if="card.kind==='warning'" d="M12 4.5l8.5 14.5h-17z" opacity=".35"/>
              <circle v-else cx="12" cy="12" r="9" :opacity="card.kind==='loading' ? .2 : .35"/>
              <path :d="marks[card.kind]"/>
            </svg>
            <!-- #endif -->
            <!-- #ifndef H5 -->
            <MobileIcon :name="card.kind==='success'?'check-circle-fill':card.kind==='warning'||card.kind==='error'?'warning':card.kind==='loading'?'refresh':'info'" size="20px" />
            <!-- #endif -->
          </view>
        </slot>
        <view class="glass-toast__copy">
          <text class="glass-toast__label">{{ card.text }}</text>
          <text v-if="card.description" class="glass-toast__description">{{ card.description }}</text>
        </view>
        <MobileAction v-if="card.actionLabel" class="glass-toast__action" @click="act(card.id,card.text)">{{ card.actionLabel }}</MobileAction>
      </view>
      <MobileAction class="glass-toast__corner" :class="{ 'glass-toast__covered': i>0 && !listed }" variant="icon" aria-label="关闭提示" @click="dismiss(card.id)">
        <!-- #ifdef H5 -->
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round">
          <path d="M6 6l12 12M18 6L6 18"/>
        </svg>
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <MobileIcon name="close" tone="muted" size="10px" />
        <!-- #endif -->
      </MobileAction>
    </view>
    <!-- #ifdef H5 -->
    </TransitionGroup>
    <!-- #endif -->
  </view>
</template>
<style scoped>
.glass-toaster { position:fixed; z-index:340; top:calc(var(--mobile-safe-top,0px) + 16px); left:16px; right:16px; }
.glass-toaster--bottom { top:auto; bottom:calc(var(--mobile-safe-bottom,0px) + 16px); }
.glass-toaster__head { display:flex; flex-direction:row; align-items:center; height:44px; padding:0 6px 0 16px; }
.glass-toaster__title { flex:1; color:var(--mobile-workspace-ink); font-size:15px; font-weight:600; }
.glass-toaster__pill.mobile-action { min-height:32px; min-width:36px; padding:0 14px; border-radius:16px; margin-left:8px; font-size:13px; font-weight:600; }
.glass-toast { position:absolute; top:0; left:0; right:0; transform-origin:center bottom; border-radius:22px; background-color:var(--mobile-workspace-surface); box-shadow:0 10px 30px rgba(0,0,0,.1); }
/* #ifdef APP && VUE3-VAPOR */
.glass-toast--lit { background-color:var(--mobile-glass-popup-fill,var(--mobile-workspace-surface)); }
/* #endif */
.glass-toast__body { display:flex; flex-direction:row; align-items:center; padding:12px 12px 12px 16px; min-height:56px; }
.glass-toast__covered { opacity:0; }
.glass-toast__corner.mobile-action { position:absolute; top:-6px; left:-6px; width:22px; height:22px; min-height:22px; min-width:22px; border-radius:11px; padding:0; background-color:var(--mobile-workspace-surface); }
.glass-toast__icon { margin-right:12px; color:#0088ff; }
.glass-toast__icon--success { color:#16a34a; }
.glass-toast__icon--warning { color:#d97706; }
.glass-toast__icon--error { color:#e11d48; }
.glass-toast__copy { flex:1; display:flex; flex-direction:column; }
.glass-toast__label,.glass-toast__description { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-label,14px); line-height:1.375; }
.glass-toast__label { font-weight:600; }
.glass-toast__description { opacity:.7; margin-top:2px; }
/* #ifdef H5 */
.glass-toast__label,.glass-toast__description { font-size:max(14px,var(--mobile-type-label,14px)); line-height:20px; }
.glass-toast__description { font-weight:400; }

.glass-toaster { width:min(360px,calc(100vw - 32px)); margin-inline:auto; max-height:calc(100dvh - 32px); }
.mobile-sheet .glass-toaster { position:absolute; top:24px; left:20px; right:20px; width:auto; max-width:360px; }
.glass-toaster--end { margin-right:0; }
.glass-toaster--bottom { bottom:calc(var(--keyboard-inset,0px) + var(--mobile-safe-bottom,0px) + 16px); }
.glass-toaster__head { position:relative; box-sizing:border-box; }
.glass-toaster__head::before { content:""; position:absolute; inset:-16px -16px -10px; backdrop-filter:blur(6px); mask-image:linear-gradient(#000 60%,transparent); pointer-events:none; }
.glass-toaster__title { position:relative; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.glass-toaster__pill.mobile-action { height:32px; border:1px solid transparent; background:var(--mobile-workspace-surface); color:var(--mobile-workspace-ink); box-shadow:0 2px 5px #0001,inset 0 1px 3px #0002,inset 0 -1px 2px #fff5; }
.glass-toaster__pill.mobile-action:has(svg) { padding:0 10px; }
.glass-toast { touch-action:none; user-select:none; border:1px solid transparent; box-sizing:border-box; }
.glass-toast__body { box-sizing:border-box; gap:12px; border-radius:inherit; }
.glass-toast--behind { pointer-events:none; }
.glass-toast:focus { outline:none; }
.glass-toast:focus-visible { outline:2px solid #3291ff; outline-offset:2px; }
.glass-toast__label,.glass-toast__description { line-height:1.375; }
.glass-toast .glass-toast__icon { display:flex; flex:none; margin:0; color:var(--mobile-workspace-ink); }
.glass-toast__copy { min-width:0; text-align:left; overflow-wrap:anywhere; padding-block:2px; }
.glass-toast__action.mobile-action {
  display:inline-flex; align-items:center; justify-content:center; line-height:1.25;
  font-size:13px; font-weight:600; border-radius:16px; padding:0 14px; height:32px; min-height:32px;
  background:color-mix(in srgb,currentColor 10%,transparent); color:var(--mobile-workspace-ink);
}
.glass-toast__corner.mobile-action { box-shadow:0 0 0 .5px #0002,0 2px 6px #0002; z-index:1; }
.glass-toaster svg { pointer-events:none; }
/* uni-button clips overflow. Let the transparent touch area extend past
   the 22px glyph and 32px pills without resizing the toast stack. */
.glass-toast__corner.mobile-action,
.glass-toaster__pill.mobile-action,
.glass-toast__action.mobile-action { overflow:visible; }
@media (any-pointer:coarse) {
  .glass-toast__corner.mobile-action::before,
  .glass-toaster__pill.mobile-action::before,
  .glass-toast__action.mobile-action::before {
    content:""; position:absolute; left:50%; top:50%; transform:translate(-50%,-50%);
    width:max(100%,44px); height:max(100%,44px);
  }
}
@media (hover:hover) {
  .glass-toast:not(:hover,:focus-within) .glass-toast__corner { opacity:0; }
}
.notice-leave-active { pointer-events:none; }
@media (prefers-reduced-motion:no-preference) {
  .glass-toast--lit.notice-leave-active:not(.glass-toast--drag) { animation:none; transition:opacity .15s ease-out,scale .15s ease-out,filter .15s ease-out; }
  .glass-toast--lit.notice-leave-to { opacity:0; filter:blur(10px); scale:1.03; }
  .glass-toast--lit { animation:toast-arrive .647s linear(0,.078,.256,.469,.672,.839,.962,1.041,1.082,1.095,1.089,1.072,1.052,1.033,1.017,1.005,.997,.992,.991,.991,.993,.995,.997,.998,1) .228s backwards; }
  .glass-toast--lit:not(.glass-toast--drag),.glass-toaster { transition:transform .45s cubic-bezier(.22,1,.36,1),height .45s cubic-bezier(.22,1,.36,1); }
  .glass-toast__body { transition:opacity .2s; }
  .glass-toast--behind .glass-toast__body { transition-delay:.3s; }
  .glass-toast__icon--loading { animation:toast-spin .8s linear infinite; }
  @keyframes toast-spin { to { rotate:360deg; } }
  @keyframes toast-arrive { from { scale:.8; opacity:0; } }
}
@media (prefers-reduced-motion:reduce) {
  .glass-toast__icon--loading { animation:toast-breathe 1.6s ease-in-out infinite; }
  @keyframes toast-breathe { 50% { opacity:.35; } }
}
@media not ((prefers-reduced-transparency:reduce) or (prefers-contrast:more) or (forced-colors:active)) {
  /* GlassToaster uses neutral ink and solid header controls in both schemes. */
  .glass-toaster:has(.glass-toast--lit) .glass-toaster__pill.mobile-action {
    background:var(--toast-control,#fff);
    color:var(--toast-ink,#171717);
  }
  .glass-toaster:has(.glass-toast--lit) .glass-toaster__title,
  .glass-toast--lit .glass-toast__label,.glass-toast--lit .glass-toast__description,
  .glass-toast--lit .glass-toast__icon,.glass-toast--lit .glass-toast__action.mobile-action { color:var(--toast-ink,#171717); }
  .glass-toast--lit .glass-toast__corner.mobile-action {
    color:var(--toast-close-ink,#525252);
    background:var(--toast-close,#fff);
    box-shadow:0 0 0 .5px var(--toast-edge,rgb(0 0 0 / 12%)),0 2px 6px var(--toast-shade,rgb(0 0 0 / 12%));
  }
  .glass-toast--lit .glass-toast__corner.mobile-action:hover { color:var(--toast-ink,#171717); }
  .glass-toast--lit { background:var(--lens-panel,var(--mobile-workspace-surface)); backdrop-filter:blur(10.25px) saturate(150%); }
}
 /* #endif */
</style>

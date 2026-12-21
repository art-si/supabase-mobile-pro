<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { useControlGlass } from '../display-settings'
import MobileConfirmDialog from './MobileConfirmDialog.vue'
import MobileCheckMark from './MobileCheckMark.vue'
import MobileIcon from './MobileIcon.vue'

const props = defineProps<{ trackId: string; label: string; disabled: boolean; busy: boolean; done?: boolean; idleLabel?: string; readyLabel?: string; pendingLabel?: string; successLabel?: string; size?: 'default' | 'xl'; fill?:boolean; mirror?:boolean }>()
const emit = defineEmits<{ confirm: [] }>()
const glass = useControlGlass()
const asking = ref(false)
const dragging = ref(false)
const offset = ref(0)
const ready = ref(false)
let origin = 0
let distance = 0
let suppressUntil = 0
let trail: { x:number; at:number }[] = []

function reset() {
  dragging.value = ready.value = false
  offset.value = 0
}
watch(() => [props.disabled, props.busy, props.done, props.label], () => {
  asking.value = false
  reset()
})
function confirm() {
  if (!props.disabled && !props.busy && !props.done) emit('confirm')
}
function request() {
  if (!props.disabled && !props.busy && !props.done && Date.now() > suppressUntil) asking.value = true
}
function start(x: number) {
  if (props.disabled || props.busy || props.done || asking.value) return
  let box: { left: number; width: number } | undefined
  // #ifdef H5
  box = document.getElementById(props.trackId)?.getBoundingClientRect()
  // #endif
  // #ifdef APP && VUE3-VAPOR
  const native = uni as typeof uni & { getElementById?: (id: string) => { getBoundingClientRect(): { left: number; width: number } } | null }
  box = native.getElementById?.(props.trackId)?.getBoundingClientRect()
  // #endif
  const height = props.size === 'xl' ? 96 : 52
  if (!box || box.width < height + 76 || x < box.left || x > box.left + height - 4) return
  origin = x
  trail = [{ x, at:Date.now() }]
  distance = box.width - height
  dragging.value = true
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
type Contact = { touches: ArrayLike<{ clientX: number }>; changedTouches: ArrayLike<{ clientX: number }> }
function touchStart(e: Contact) { if (e.touches.length === 1) start(e.touches[0].clientX); else reset() }
function touchMove(e: Contact) { if (e.touches.length === 1) move(e.touches[0].clientX); else reset() }
function touchEnd(e: Contact) { if (e.changedTouches.length) finish(e.changedTouches[0].clientX); else reset() }
// #ifdef H5
function pointerDown(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return
  start(e.clientX)
  if (dragging.value) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function pointerMove(e: PointerEvent) { if (e.pointerType === 'mouse') move(e.clientX) }
function pointerUp(e: PointerEvent) { if (e.pointerType === 'mouse') finish(e.clientX) }
const events = new AbortController()
onMounted(() => {
  const track = document.getElementById(props.trackId)
  const options = { signal: events.signal }
  track?.addEventListener('pointerdown', pointerDown, options)
  track?.addEventListener('pointermove', pointerMove, options)
  track?.addEventListener('pointerup', pointerUp, options)
  track?.addEventListener('pointercancel', reset, options)
})
onBeforeUnmount(() => events.abort())
// #endif
</script>

<template>
  <view class="slide-confirm">
    <view :id="trackId" class="slide-confirm__track" :class="{
      'slide-confirm__track--glass': glass, 'slide-confirm__track--xl': size === 'xl', 'slide-confirm__track--result': busy || done, 'slide-confirm__track--disabled': disabled && !busy && !done,
      'slide-confirm__track--ready': ready || done, 'slide-confirm__track--dragging': dragging
    }" :data-slide-offset="offset" :data-mirror="mirror || undefined" role="button" :aria-label="label" :tabindex="disabled ? -1 : 0" :aria-disabled="disabled" :aria-busy="busy"
      @click="request" @keydown="preventActionKey" @keyup="activateActionKey($event, request)"
      @touchstart="touchStart" @touchmove="touchMove" @touchend="touchEnd" @touchcancel="reset"
    >
      <view v-if="glass && fill !== false && !done && !busy" class="slide-confirm__fill" :class="{ 'slide-confirm__fill--xl': size === 'xl' }" :style="{ width: (offset + (size === 'xl' ? 48 : 26)) + 'px', opacity: Math.min(1, offset / 6) }" />
      <text class="slide-confirm__label" :class="{ 'slide-confirm__label--xl': size === 'xl', 'slide-confirm__label--result': size === 'xl' && (busy || done) }">{{ done ? successLabel || '已提交' : busy ? pendingLabel || '正在提交…' : ready ? readyLabel || '松开确认' : idleLabel || '滑动' + label }}</text>
      <view v-if="size === 'xl' && (busy || done)" class="slide-confirm__result" :class="{'slide-confirm__result--done': done}" aria-hidden="true">
        <MobileCheckMark v-if="done" size="32px" color="#ffffff" />
        <view v-else class="slide-confirm__spinner" />
      </view>
      <view v-if="!busy && !done" class="slide-confirm__thumb" :class="{ 'slide-confirm__thumb--xl': size === 'xl' }" :style="{ transform: 'translateX(' + offset + 'px)' }" aria-hidden="true">
        <!-- Keep the original touch target mounted through the release event. -->
        <slot name="icon">
        <view v-show="ready"><MobileCheckMark size="26px" color="#163a39" /></view>
        <view v-show="!ready"><MobileIcon :name="size === 'xl' ? 'chevron' : 'arrow-right'" :size="size === 'xl' ? '26px' : '22px'" color="#163a39" /></view>
        </slot>
      </view>
    </view>
    <MobileConfirmDialog v-model="asking" :title="label + '？'" message="请核对本次填写的信息，确认后提交。"
      :destructive="false" confirm-text="确定提交" cancel-text="返回检查" :confirm-disabled="disabled" @confirm="confirm" />
  </view>
</template>

<style scoped>
.slide-confirm { min-width: 0; }
.slide-confirm__track {
  position: relative; display: flex; align-items: center; justify-content: center;
  min-height: 52px; border-radius: 26px; background-color: var(--mobile-workspace-accent, #127464);
}
.slide-confirm__track--disabled { opacity: .52; }
.slide-confirm__label { margin: 0 46px; color: var(--mobile-workspace-on-accent, #fff); font-size: var(--mobile-type-label, 14px); font-weight: 650; text-align: center; }
.slide-confirm__thumb { position: absolute; left: 4px; top: 4px; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border-radius: 22px; background-color: #fff; }
.slide-confirm__track--glass { box-shadow: 0 3px 9px rgba(0,0,0,.13); }
.slide-confirm__fill { position:absolute; top:0; left:0; height:52px; background-color:rgba(0,0,0,.18); border-top-left-radius:26px; border-bottom-left-radius:26px; }
/* #ifdef H5 */
.slide-confirm__track { cursor: pointer; touch-action: pan-y; user-select: none; }
.slide-confirm__thumb, .slide-confirm__label { pointer-events: none; }
.slide-confirm__track:focus-visible { outline: 2px solid var(--mobile-workspace-accent); outline-offset: 3px; }
.slide-confirm__track[data-glass-host] { isolation:isolate; overflow:clip; overflow-clip-margin:10px; }
.slide-confirm__track[data-glass-paint] .slide-confirm__thumb { background:transparent !important; box-shadow:none !important; z-index:3; }
.slide-confirm__track[data-glass-paint] .slide-confirm__label { opacity:1; }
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
</style>

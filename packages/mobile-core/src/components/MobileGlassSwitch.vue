<script setup lang="ts">
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { computed, ref, onBeforeUnmount } from 'vue'
import { heights, trackHeight, trackWidth, knob, inset, travel } from '../glass-switch-model'
import { useControlGlass } from '../display-settings'
// #ifdef H5
import { onMounted, watchEffect } from 'vue'
import { glassRenderer } from '../web-glass-provider'
import { elementOf, type ElementTarget } from '../form-focus'
// #endif
const enabled = defineModel<boolean>({ required:true })
const props = defineProps<{
  label:string; disabled?:boolean; master?:boolean; color?:string; description?:string
  labelSide?:'left'|'right'; size?:'sm'|'md'|'lg'; lensScale?:number; refraction?:number; knobBounce?:number
}>()
const glass = useControlGlass()
const unit = computed(() => heights[props.size ?? 'md'] / trackHeight)
const scale = computed(() => Math.min(1.8, Math.max(1, props.lensScale ?? 1.55)))
const bounce = computed(() => Math.min(.9, Math.max(0, props.knobBounce ?? .3)))
const railSize = computed(() => ({width:trackWidth * unit.value + 'px', height:trackHeight * unit.value + 'px'}))
const thumbSize = computed(() => ({
  margin:inset * unit.value + 'px', width:knob.w * unit.value + 'px', height:knob.h * unit.value + 'px'
}))
let ignoreClickUntil = 0
function toggle() { if (!props.disabled && Date.now() >= ignoreClickUntil) enabled.value = !enabled.value }
// #ifdef APP && VUE3-VAPOR
import { getCurrentInstance, watch } from 'vue'
import { createFrameScheduler } from '../frame-scheduler'
import { stepSwitch, switchGesture } from '../glass-switch-model'
import { bindGlass } from '../glass-binding'
const lensId = 'glass-switch-' + getCurrentInstance()?.uid
const railId = lensId + '-rail'
const position = { x:Number(enabled.value), v:0 }
const press = { x:0, v:0 }
const fraction = ref(position.x)
const lift = ref(0)
const tint = computed(() => Math.min(1, Math.max(0, fraction.value)))
const zoom = computed(() => 1 + (scale.value - 1) * lift.value)
const optics = computed(() => props.master || glass.value)
let gesture:ReturnType<typeof switchGesture> | undefined
let dragged:number | undefined
let startX = 0, startY = 0, lastX = 0
let lastFrame = 0, reduced = false, bound = false

// Android's adapter attaches a lens only during motion. Other renderers
// retain the same spring, translucent thumb and rim without a native shader.
function refract(active:boolean) {
  const mode = bindGlass(railId, lensId, active)
  reduced = mode === 0
  bound = active && mode > 0
}
const { schedule: wake, cancel } = createFrameScheduler(render)
function render() {
  const now = Date.now()
  const dt = lastFrame ? Math.min(1 / 30, (now - lastFrame) / 1000) : 1 / 60
  if (optics.value && !bound) refract(true)
  const moving = stepSwitch(position, press, Number(enabled.value), !!gesture, dragged,
    bounce.value, dt, reduced || !optics.value)
  fraction.value = position.x
  lift.value = reduced || !optics.value ? 0 : Math.min(1.15, Math.max(-.12, press.x))
  lastFrame = moving ? now : 0
  if (moving) wake()
  if (bound && (!optics.value || (!moving && !gesture))) refract(false)
}
watch([enabled, optics], wake)
onBeforeUnmount(() => {
  if (bound) refract(false)
  cancel()
})

type Finger = {clientX:number; clientY:number}
type Contact = { touches:ArrayLike<Finger>; changedTouches?:ArrayLike<Finger> }
function cancelTouch() {
  if (!gesture) return
  ignoreClickUntil = Date.now() + 350
  gesture = undefined
  dragged = undefined
  wake()
}
function startTouch(event:Contact) {
  if (props.disabled || event.touches.length !== 1) return cancelTouch()
  const finger = event.touches[0]
  startX = lastX = finger.clientX
  startY = finger.clientY
  gesture = switchGesture(startX, Date.now(), enabled.value)
  wake()
}
function moveTouch(event:Contact) {
  if (!gesture || props.disabled || event.touches.length !== 1) return cancelTouch()
  const finger = event.touches[0]
  lastX = finger.clientX
  const dy = Math.abs(finger.clientY - startY)
  if (dragged === undefined && dy > 5 && dy > Math.abs(lastX - startX)) return cancelTouch()
  dragged = gesture.move(lastX, Date.now(), unit.value)
  wake()
}
function finishTouch(event:Contact) {
  if (!gesture || props.disabled) return cancelTouch()
  enabled.value = gesture.finish(event.changedTouches?.[0]?.clientX ?? lastX, Date.now())
  cancelTouch()
}
// #endif
// #ifdef H5
// The master must survive its own off transition. Its lifetime cannot depend
// on the workspace renderer it just turned off.
const track = ref<ElementTarget>()

let stop: (() => void) | undefined
onMounted(() => {
  const host = elementOf(track.value)
  if (!host) return
  const media = matchMedia('(prefers-reduced-motion:reduce),(prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active)')
  stop = watchEffect(cleanup => {
    if (!props.master && !glass.value) return
    let binding: { remove: () => void } | undefined
    let generation = 0
    function refresh() {
      const ticket = ++generation
      binding?.remove()
      binding = undefined
      if (media.matches) return
      void glassRenderer.switch().then(bindTrack => {
        if (ticket !== generation || !host?.isConnected) return
        binding = bindTrack(host, next => {
          if (!props.disabled && next !== enabled.value) enabled.value = next
        })
      }).catch(() => { /* Keep the accessible CSS control when offline. */ })
    }
    media.addEventListener('change', refresh)
    refresh()
    cleanup(() => {
      generation++
      media.removeEventListener('change', refresh)
      binding?.remove()
    })
  })
})
onBeforeUnmount(() => stop?.())
// #endif
</script>
<template>
    <view class="glass-setting__row" :class="{ 'glass-setting__row--inline': labelSide === 'right' }" role="switch" :tabindex="disabled ? -1 : 0" :aria-label="label" :aria-disabled="disabled"
      :aria-checked="enabled" @click="toggle" @keydown="preventActionKey" @keyup="activateActionKey($event, toggle)">
      <view class="glass-setting__copy" :class="{ 'glass-setting__copy--inline': labelSide === 'right' }">
        <text class="glass-setting__title" :class="{ 'glass-setting__title--compact': labelSide === 'right' }">{{ label }}</text>
        <text v-if="description" class="glass-setting__description">{{ description }}</text>
      </view>
      <!-- #ifdef APP && VUE3-VAPOR -->
      <view :id="railId" class="glass-setting__rail" :style="{width:(trackWidth * unit + 32) + 'px', height:Math.max(48, 90 * unit) + 'px'}"
        aria-hidden="true" @touchstart="startTouch" @touchmove="moveTouch" @touchend="finishTouch" @touchcancel="cancelTouch">
        <view class="glass-setting__track" :style="railSize">
          <view class="glass-setting__fill glass-setting__track--on" :style="{opacity:tint, backgroundColor:color}" />
          <view :id="lensId" class="glass-setting__thumb" :style="[thumbSize, {
            transform:'translateX(' + (fraction * travel * unit) + 'px) scale(' + zoom + ')',
            backgroundColor:'rgba(255,255,255,' + (1 - .87 * Math.min(1, Math.max(0, lift))) + ')'
          }]" />
        </view>
      </view>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <view ref="track" class="glass-setting__track" :class="{ 'glass-setting__track--on': enabled }"
        :style="[railSize, { '--glass-checked': color }]" :data-lens-scale="scale" :data-refraction="refraction" :data-knob-bounce="bounce" aria-hidden="true">
        <view class="glass-setting__thumb" :style="[thumbSize, {transform:'translateX(' + (enabled ? travel * unit : 0) + 'px)'}]" />
      </view>
      <!-- #endif -->
    </view>
</template>
<style scoped>
.glass-setting__row { display: flex; flex-direction: row; align-items: center; justify-content: space-between; min-height: 48px; }
.glass-setting__title { color: var(--mobile-workspace-ink, #202124); font-size: var(--mobile-type-body, 16px); font-weight: 600; }
.glass-setting__copy { display:flex; flex-direction:column; flex-shrink:1; min-width:0; }
.glass-setting__row--inline { flex-direction:row-reverse; justify-content:flex-end; }
/* #ifdef APP && VUE3-VAPOR */
.glass-setting__copy--inline { margin-left:12px; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-setting__row--inline { gap:12px; }
/* #endif */
.glass-setting__title--compact { font-size:13px; line-height:19.5px; font-weight:500; }
.glass-setting__description { color:var(--mobile-workspace-muted,#737373); font-size:12px; line-height:18px; }
.glass-setting__track { position:relative; display:flex; flex-direction:column; flex-shrink:0; border-radius:999px; background-color:var(--mobile-workspace-line,#d8d8de); }
.glass-setting__track--on { background-color:var(--mobile-workspace-accent,#5145bf); }
.glass-setting__thumb { flex-shrink:0; border-radius:999px; background-color:#fff; box-shadow:0 3px 6px rgba(0,0,0,.2); }
/* #ifdef APP && VUE3-VAPOR */
.glass-setting__rail { display:flex; align-items:center; justify-content:center; margin-right:-16px; flex-shrink:0; }
.glass-setting__fill { position:absolute; left:0; right:0; top:0; bottom:0; border-radius:999px; }
.glass-setting__track { overflow:visible; }
.glass-setting__thumb { border:1px solid rgba(255,255,255,.8); box-sizing:border-box; }
/* #endif */
/* #ifdef H5 */
.glass-setting__row { cursor:pointer; border-radius:12px; user-select:none; }
.glass-setting__track { touch-action:pan-y; }
.glass-setting__track--on { background-color:var(--glass-checked,var(--mobile-workspace-accent,#5145bf)); }
.glass-setting__row[aria-disabled="true"] { opacity:.5; cursor:default; }
.glass-setting__track[data-glass-track] { position:relative; overflow:clip; overflow-clip-margin:23px; background:transparent; box-shadow:none; }
.glass-setting__track[data-glass-track] .glass-setting__thumb { opacity:0; }
.glass-setting__row:focus-visible { outline: 2px solid var(--mobile-workspace-accent); }
.glass-setting__track { box-shadow: inset 0 1px 3px #0003, inset 0 -1px 1px #fff5; }
@media (prefers-reduced-motion: no-preference) {
  .glass-setting__thumb { transition: transform 280ms cubic-bezier(.22,1.35,.35,1), width 140ms, background-color 140ms, box-shadow 140ms; }
  @media not ((prefers-reduced-transparency: reduce) or (prefers-contrast: more) or (forced-colors: active)) {
    .glass-setting__row:active .glass-setting__thumb {
      background-color: #ffffff85;
      box-shadow: inset 0 1px 2px #fff, inset 0 -2px 4px #fff9, 0 3px 8px #0003;
    }
  }
}
/* #endif */
</style>

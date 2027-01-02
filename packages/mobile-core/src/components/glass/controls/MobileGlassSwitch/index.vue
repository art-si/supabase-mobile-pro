<script setup lang="ts">
import { activateActionKey, preventActionKey } from '../../../../utils/forms/action-keyboard'
import { computed, ref, onBeforeUnmount } from 'vue'
import { heights, trackHeight, trackWidth, knob, inset, travel } from '../../../../utils/glass/models/glass-switch-model'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
// #ifdef H5
import { onMounted, watchEffect } from 'vue'
import { glassRenderer } from '../../../../utils/glass/web/render/web-glass-provider'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif
const enabled = defineModel<boolean>({ required:true })
const props = defineProps<{
  label:string; disabled?:boolean; master?:boolean; color?:string; description?:string
  labelSide?:'left'|'right'; size?:'sm'|'md'|'lg'; lensScale?:number; refraction?:number; knobBounce?:number
  /** Match the React gallery's track drag and pointerup / next activation sequence. */
  reactActivation?:boolean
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
let pendingPointerClick = false
function toggle() {
  if (pendingPointerClick) {
    pendingPointerClick = false
    return
  }
  if (!props.disabled && Date.now() >= ignoreClickUntil) enabled.value = !enabled.value
}
// #ifdef APP && VUE3-VAPOR
import { getCurrentInstance, inject, onMounted as onNativeMounted, watch } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import { openTrackCanvas, paintSwitch, trackLight, trackAccent } from '../../../../utils/glass/native/native-glass-tracks'
import { createFrameScheduler } from '../../../../utils/layout/frame-scheduler'
import { stepSwitch, switchGesture, switchFinger, type SwitchFinger } from '../../../../utils/glass/models/glass-switch-model'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import MobileGlassRim from '../../surfaces/MobileGlassRim/index.vue'
const instance = getCurrentInstance()!
const palette = inject(systemInsetsKey, null)
const lensId = 'glass-switch-' + instance.uid
const canvasId = lensId + '-canvas'
const canvasStyle = computed(() => ({
  width:257 * unit.value + 'px', height:240 * unit.value + 'px',
  left:(16 - 60 * unit.value) + 'px',
  top:(Math.max(48, 90 * unit.value) / 2 - 80 * unit.value) + 'px',
}))
const painted = ref(false)
const nativeMasterTrack = computed(() => {
  // #ifdef APP-HARMONY
  return !!props.master
  // #endif
  // #ifndef APP-HARMONY
  return false
  // #endif
})
// Harmony's track painter acknowledges commands, not a presented frame.
// The appearance master stays usable through a route/graphics-surface change
// without relying on the same Canvas it switches off.
const showCanvas = computed(() => !nativeMasterTrack.value && painted.value)
const light = trackLight()
let canvas:CanvasRenderingContext2D | undefined
let disposed = false
const railId = lensId + '-rail'
const position = { x:Number(enabled.value), v:0 }
const press = { x:0, v:0 }
const fraction = ref(position.x)
const dragging = ref(false)
const railPosition = computed(() => nativeMasterTrack.value && !dragging.value ? Number(enabled.value) : fraction.value)
const lift = ref(0)
const tint = computed(() => Math.min(1, Math.max(0, railPosition.value)))
const zoom = computed(() => 1 + (scale.value - 1) * lift.value)
const clear = computed(() => Math.min(1, Math.max(0, lift.value)))
// The Harmony master tracks a drag directly even on hosts without a
// reduced-motion API. It does not spring after release.
const optics = computed(() => !nativeMasterTrack.value && (props.master || glass.value))
let gesture:ReturnType<typeof switchGesture> | undefined
let dragged:number | undefined
let startX = 0, startY = 0, lastX = 0
let cadence = 1 / 60
let lastFrame = 0, reduced = false, bound = false

// Keep the view-based fallback interactive until the first successful paint.
onNativeMounted(() => {
  if (nativeMasterTrack.value) return
  openTrackCanvas(canvasId, instance.proxy, context => {
    if (disposed || nativeMasterTrack.value) return
    canvas = context
    // Query animation scale without attaching a second lens over the pixels.
    refract(false)
    wake()
  })
})
function refract(active:boolean) {
  const mode = bindGlass(railId, lensId, active)
  reduced = mode === 0
  // Android queues the attachment before returning its motion preference.
  // Even mode 0 needs a matching detach. Only -1 means not mounted.
  bound = active && mode >= 0
}
const { schedule: wake, cancel } = createFrameScheduler(render)
function render() {
  const now = Date.now()
  const dt = lastFrame ? Math.min(1 / 30, (now - lastFrame) / 1000) : cadence
  // A held switch can sleep between events. Preserve the last frame interval
  // while in contact so release uses the same spring clock as dragging.
  if (gesture && dt > 0) cadence = dt
  else if (!gesture) cadence = 1 / 60
  if (optics.value && !canvas && !bound) refract(true)
  const moving = stepSwitch(position, press, Number(enabled.value), !!gesture, dragged,
    bounce.value, dt, reduced || !optics.value)
  fraction.value = position.x
  lift.value = reduced || !optics.value ? 0 : Math.min(1.15, Math.max(-.12, press.x))
  let glowing = false
  if (canvas && optics.value) {
    const colors = palette?.value
    const dark = colors?.['--mobile-glass-track'] === '#34353b'
    glowing = light.step(!!gesture, reduced, dt)
    try {
      painted.value = paintSwitch(canvas,unit.value,position.x,press.x,scale.value,
        props.refraction ?? 26, trackAccent(props.color || '',colors),
        dark, colors?.['--mobile-workspace-surface'] || '',light)
    } catch {
      // Some hosts expose Canvas2D without functional pixel readback.
      canvas = undefined
      painted.value = false
    }
  } else painted.value = false
  lastFrame = moving || glowing ? now : 0
  if (moving || glowing) wake()
  if (bound && (reduced || !optics.value || (!moving && !gesture))) refract(false)
}
watch([enabled, optics, unit, scale, () => props.refraction, () => props.color, () => palette?.value], wake)
onBeforeUnmount(() => {
  disposed = true
  canvas = undefined
  if (bound) refract(false)
  cancel()
})

type Contact = { touches:ArrayLike<SwitchFinger>; changedTouches?:ArrayLike<SwitchFinger> }
let fingerId:number | undefined
function cancelTouch() {
  if (!gesture) return
  ignoreClickUntil = Date.now() + 350
  light.release()
  gesture = undefined
  if (nativeMasterTrack.value) dragging.value = false
  fingerId = undefined
  dragged = undefined
  wake()
}
watch(() => props.disabled, disabled => { if (disabled) cancelTouch() })
function startTouch(event:Contact) {
  if (props.disabled || gesture || event.touches.length !== 1) return
  if (canvas) refract(false)
  const finger = event.touches[0]
  fingerId = finger.identifier
  startX = lastX = finger.clientX
  startY = finger.clientY
  if (canvas) light.touch(canvasId,unit.value,startX,startY)
  gesture = switchGesture(startX, Date.now(), enabled.value)
  if (nativeMasterTrack.value) dragging.value = true
  wake()
}
function moveTouch(event:Contact) {
  if (!gesture || props.disabled) return cancelTouch()
  const finger = switchFinger(event.touches, fingerId)
  if (!finger) return cancelTouch()
  lastX = finger.clientX
  if (canvas) light.touch(canvasId,unit.value,lastX,finger.clientY)
  const dy = Math.abs(finger.clientY - startY)
  if (dragged === undefined && dy > 5 && dy > Math.abs(lastX - startX)) return cancelTouch()
  dragged = gesture.move(lastX, Date.now(), unit.value)
  wake()
}
function interruptTouch(event:Contact) {
  if (fingerId !== undefined && switchFinger(event.touches, fingerId)) return
  cancelTouch()
}
function finishTouch(event:Contact) {
  if (!gesture || props.disabled) return cancelTouch()
  if (fingerId !== undefined && switchFinger(event.touches, fingerId)) return
  const finger = event.changedTouches && switchFinger(event.changedTouches, fingerId)
  enabled.value = gesture.finish(finger?.clientX ?? lastX, Date.now())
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
  // The track renderer snaps to its pressed / resting state under reduced motion.
  // Removing it would also remove pointer capture and drag-to-toggle.
  const media = matchMedia('(prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active)')
  stop = watchEffect(cleanup => {
    const solid = !props.master && !glass.value
    if (solid && !props.reactActivation) return
    // The React example consumes the next activation after pointerup, even
    // if the browser omits its synthetic click. Keep that quirk in the demo.
    const matchExample = props.reactActivation
    function pointerClick(event: MouseEvent) {
      if (event.detail) pendingPointerClick = false
    }
    if (matchExample) host.addEventListener('click', pointerClick)
    let binding: { remove: () => void } | undefined
    let generation = 0
    function refresh() {
      const ticket = ++generation
      binding?.remove()
      binding = undefined
      pendingPointerClick = false
      if (!host?.isConnected) return
      // React still handles drags with a solid track. Keep the page scrollable
      // outside the track and leave the normal settings row's pan-y intact.
      if (matchExample) host.dataset.reactActivation = media.matches || solid ? 'solid' : 'glass'
      else if (media.matches) return
      void glassRenderer.switch().then(bindTrack => {
        if (ticket !== generation || !host?.isConnected) return
        binding = bindTrack(host, next => {
          pendingPointerClick = !!matchExample
          if (!props.disabled && next !== enabled.value) enabled.value = next
        })
      }).catch(() => { /* Keep the accessible CSS control when offline. */ })
    }
    media.addEventListener('change', refresh)
    refresh()
    cleanup(() => {
      generation++
      host.removeEventListener('click', pointerClick)
      if (matchExample) delete host.dataset.reactActivation
      pendingPointerClick = false
      media.removeEventListener('change', refresh)
      binding?.remove()
    })
  })
})
onBeforeUnmount(() => stop?.())
// #endif
</script>
<template>
    <view class="glass-setting__row" :class="{ 'glass-setting__row--inline': labelSide === 'right', 'glass-setting__row--master': master }" role="switch" :tabindex="disabled ? -1 : 0" :aria-label="label" :aria-disabled="disabled"
      :aria-checked="enabled" @click="toggle" @keydown="preventActionKey" @keyup="activateActionKey($event, toggle)">
      <view class="glass-setting__copy" :class="{ 'glass-setting__copy--inline': labelSide === 'right' }">
        <text class="glass-setting__title" :class="{ 'glass-setting__title--compact': labelSide === 'right' }">{{ label }}</text>
        <text v-if="description" class="glass-setting__description">{{ description }}</text>
      </view>
      <!-- #ifdef APP && VUE3-VAPOR -->
      <view :id="railId" class="glass-setting__rail" :class="{ 'glass-setting__rail--disabled': disabled, 'glass-setting__rail--inline': labelSide === 'right' }" :style="{width:(trackWidth * unit + 32) + 'px', height:Math.max(48, 90 * unit) + 'px'}"
        aria-hidden="true" @touchstart="startTouch" @touchmove="moveTouch" @touchend="finishTouch" @touchcancel="interruptTouch">
        <view class="glass-setting__track" :style="[railSize,{opacity:showCanvas ? 0 : 1}]">
          <view class="glass-setting__fill glass-setting__track--on" :style="{opacity:tint, backgroundColor:color}" />
          <view :id="lensId" class="glass-setting__thumb" :style="[thumbSize, {
            transform:'translateX(' + (railPosition * travel * unit) + 'px) scale(' + zoom + ')',
            backgroundColor:'rgba(255,255,255,' + (1 - .87 * clear) + ')',
            boxShadow:'0 ' + (2 + 3 * clear) + 'px ' + (4 + 4 * clear) + 'px rgba(0,0,0,.16)'
          }]">
            <MobileGlassRim v-if="optics && !showCanvas" traveling :style="{opacity:clear}" />
          </view>
        </view>
        <canvas v-if="!nativeMasterTrack" :id="canvasId" type="2d" class="glass-setting__canvas" aria-hidden="true"
          :style="[canvasStyle,{opacity:showCanvas ? 1 : 0}]" />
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
.glass-setting__description { font-weight:400; color:var(--mobile-workspace-muted,#737373); font-size:12px; line-height:18px; }
.glass-setting__track { position:relative; display:flex; flex-direction:column; flex-shrink:0; border-radius:999px; background-color:var(--mobile-workspace-line,#d8d8de); }
.glass-setting__track--on { background-color:var(--mobile-workspace-accent,#5145bf); }
.glass-setting__thumb { flex-shrink:0; border-radius:999px; background-color:#fff; box-shadow:0 3px 6px rgba(0,0,0,.2); }
/* #ifdef APP && VUE3-VAPOR */
.glass-setting__canvas { position:absolute; pointer-events:none; }
/* The canvas has 16px of bleed on each side. Inline switches lead the row. */
.glass-setting__rail--inline { margin-left:-16px; }
.glass-setting__rail--disabled { opacity:.4; }
.glass-setting__rail { position:relative; overflow:visible; display:flex; align-items:center; justify-content:center; margin-right:-16px; flex-shrink:0; }
.glass-setting__fill { position:absolute; left:0; right:0; top:0; bottom:0; border-radius:999px; }
.glass-setting__track { overflow:visible; background-color:var(--mobile-glass-track,#c6c5c9); }
.glass-setting__thumb { position:relative; box-sizing:border-box; }
/* #endif */
/* #ifdef APP-HARMONY */
/* Vapor clips the expanded knob at the component bounds. Include the
   settings card inset in those bounds while keeping the track in place. */
.glass-setting__row { overflow:visible; }
.glass-setting__row--master { margin:-8px -16px; padding:8px 16px; }
/* #endif */
/* #ifdef MP-WEIXIN */
.glass-setting__thumb { transition:transform 280ms cubic-bezier(.22,1.35,.35,1); }
.glass-setting__track { box-shadow:inset 0 1px 3px #0003; }
/* #endif */
/* #ifdef H5 */
.glass-setting__row { cursor:pointer; border-radius:12px; user-select:none; }
.glass-setting__track { touch-action:pan-y; }
.glass-setting__track[data-react-activation] { touch-action:none; }
/* Give a fingertip the full row height without resizing the optical track. */
@media (any-pointer:coarse) {
  .glass-setting__track::before {
    content:"";
    position:absolute;
    top:50%;
    left:-8px;
    right:-8px;
    height:48px;
    transform:translateY(-50%);
  }
}
@supports not (overflow-clip-margin:23px) {
  .glass-setting__track[data-glass-track] { overflow:visible; }
}
.glass-setting__track--on { background-color:var(--glass-checked,var(--mobile-workspace-accent,#5145bf)); }
.glass-setting__row[aria-disabled="true"] { cursor:not-allowed; }
.glass-setting__row[aria-disabled="true"] .glass-setting__track { opacity:.4; }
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

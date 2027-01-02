<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import MobileCheckMark from '../MobileCheckMark/index.vue'
import { activateButtonKey, preventActionKey } from '../../../utils/forms/action-keyboard'
// #ifdef APP && VUE3-VAPOR
import MobileIcon from '../../base/MobileIcon/index.vue'
// #endif
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { openTrackCanvas, paintCheck, trackLight } from '../../../utils/glass/native/native-glass-tracks'
// #ifdef APP-ANDROID && VUE3-VAPOR
import { updateGlassCheck } from '../../../utils/glass/render/glass-bridge'
import { useNativeGlassReturn } from '../../../composables/glass/controls/native-glass-return'
import { checkLens } from '../../../utils/glass/render/glass-track-optics'
import { checkWells, trackAccent, trackTokens } from '../../../utils/glass/native/native-glass-tracks'
// #endif
import { stepCheck } from '../../../utils/glass/render/glass-track-optics'
import { switchFinger, type SwitchFinger } from '../../../utils/glass/models/glass-switch-model'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  modelValue: boolean
  /** Use the workspace sign-in control's size, spacing and glass well. */
  workbench?: boolean
  /** Native selection rows own the label, focus and activation. */
  indicatorOnly?: boolean
  /** The React gallery presses the indicator and activates from either it or its label. */
  reactActivation?: boolean
  disabled?: boolean
  ariaLabel?: string
  ariaDescribedby?: string
  ariaInvalid?: boolean
  shape?: 'circle' | 'square'
  indicatorSize?: string
  iconSize?: string
  checkedColor?: string
  uncheckedColor?: string
}>(), { shape: 'circle', indicatorSize: '18px', ariaInvalid: undefined })
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const glass = useControlGlass()
const size = computed(() => props.workbench ? '22px' : props.indicatorSize)
const idleColor = computed(() => props.workbench ? '#66738a' : props.uncheckedColor)
const choiceStyle = computed(() => props.workbench ? { minHeight: '44px' } : undefined)
// The material can change independently of the field's chosen shape.
const square = computed(() => props.shape === 'square')
const checkInk = computed(() => props.checkedColor ? '#ffffff' : 'var(--mobile-workspace-on-accent,#ffffff)')
const centeredMarks = inject('mobile-glass-controls', false)
const painted = ref(false)

function toggle() {
  if (!props.indicatorOnly && !props.disabled) emit('update:modelValue', !props.modelValue)
}
// #ifndef APP && VUE3-VAPOR
// H5 Vapor's UniButton already turns its Space/Enter lifecycle into a click.
// A second authored handler would click twice, undoing the checkbox change.
const uniOwnsCheckboxKeys =
  // #ifdef H5 && VUE3-VAPOR
  true
  // #endif
  // #ifndef H5 && VUE3-VAPOR
  false
  // #endif
const checkboxKeydown = uniOwnsCheckboxKeys ? undefined : preventActionKey
const checkboxKeyup = uniOwnsCheckboxKeys ? undefined : activateButtonKey
// #endif
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
const instance = getCurrentInstance()
const indicatorId = 'glass-check-' + instance?.uid
const lensId = indicatorId + '-lens'
const canvasId = indicatorId + '-canvas'
const palette = inject(systemInsetsKey, null)
const unit = computed(() => /^\d+(?:\.\d+)?px$/.test(size.value) ? parseFloat(size.value)/100 : 0)
const active = computed(() => glass.value && unit.value > 0)
const fill = { x:Number(props.modelValue), v:0 }
const pressure = { x:0, v:0 }
const light = trackLight()
const frames = createFrameScheduler(draw)
const nativeLens = ref(false)
// #ifdef APP-ANDROID && VUE3-VAPOR
// Render the lens host on the first pass. A mounted canvas owns a TextureView
// and must never be reused as a foreground drawable host.
nativeLens.value = true
// #endif
const held = ref(false)
// Fading the row creates a clipped Android layer. Fade the lens and label
// separately so the expanding rim and its shadow can cross the row bounds.
const pressOpacity = computed(() => props.workbench && painted.value && held.value && !props.disabled ? .78 : 1)
const lensBounds = computed(() => ({
  width:180*unit.value+'px', height:260*unit.value+'px',
  left:-40*unit.value+'px', top:-40*unit.value+'px', opacity:painted.value ? pressOpacity.value : 0,
}))
let attempts = 0
let paused = false
let canvas:CanvasRenderingContext2D | undefined
let reduced = false, last = 0, generation = 0
let fingerId:number | undefined
// #ifdef APP-ANDROID && VUE3-VAPOR
function pigment(color:string) {
  if (/^#[0-9a-f]{6}$/i.test(color)) return parseInt(color.slice(1),16)
  if (/^#[0-9a-f]{3}$/i.test(color)) return parseInt(color.slice(1).replace(/./g,c => c+c),16)
  return -1
}
function paintAndroidCheck() {
  const colors = palette?.value
  const dark = colors?.['--mobile-glass-track'] === '#34353b'
  const tokens = trackTokens(dark)
  const brand = pigment(trackAccent(props.checkedColor || '',colors) || tokens.accent)
  const ink = pigment(!props.checkedColor && colors?.['--mobile-workspace-on-accent'] || '#ffffff')
  if (brand < 0 || ink < 0) return -1
  const lens = checkLens(pressure.x, square.value)
  light.record(lens)
  return updateGlassCheck(lensId,Math.max(0,Math.min(1,fill.x)),lens.hx,lens.radius,lens.bevel,
    lens.refract,lens.shadowOpacity,lens.shadowSoftness,lens.shadowOffset,light.x,light.y,
    light.strength*(dark ? .16 : .3),brand,ink,dark ? checkWells.dark : checkWells.light)
}
// #endif
function draw() {
  if (paused || (!canvas && !nativeLens.value) || !active.value) return
  const now = Date.now()
  const dt = last ? Math.max(0,Math.min(1/30,(now-last)/1000)) : 1/60
  const moving = stepCheck(fill,pressure,Number(props.modelValue),held.value,dt,reduced || !!props.disabled)
  const glowing = light.step(held.value,reduced || !!props.disabled,dt)
  // #ifdef APP-ANDROID && VUE3-VAPOR
  if (nativeLens.value) {
    let status = -1
    try { status = paintAndroidCheck() }
    catch { /* The optional Android lens may be unavailable. */ }
    painted.value = status > 0
    if (!painted.value) {
      if (++attempts < (status === 0 ? 12 : 3)) frames.schedule()
      else openCanvas()
      return
    }
    attempts = 0
  }
  // #endif
  if (canvas) {
    try {
      painted.value = paintCheck(canvas,unit.value,fill.x,pressure.x,square.value,
        props.checkedColor || '',palette?.value,light,props.workbench)
    } catch {
      painted.value = false
      canvas = undefined
      return
    }
  }
  last = moving || glowing ? now : 0
  if (last) frames.schedule()
}
function resetCanvas() {
  generation++
  frames.cancel()
  canvas = undefined
  nativeLens.value = false
  attempts = 0
  painted.value = held.value = false
  fingerId = undefined
  last = 0
  light.release()
  light.step(false,true,0)
}
function mountCanvas() {
  resetCanvas()
  if (paused || !active.value) return
  reduced = bindGlass('', '', false) === 0
  stepCheck(fill,pressure,Number(props.modelValue),false,0,true)
  // #ifdef APP-ANDROID && VUE3-VAPOR
  nativeLens.value = true
  frames.schedule()
  return
  // #endif
  // #ifndef APP-ANDROID && VUE3-VAPOR
  openCanvas()
  // #endif
}
function openCanvas() {
  const ticket = generation
  nativeLens.value = false
  void nextTick(() => {
    if (ticket !== generation || !active.value) return
    openTrackCanvas(canvasId,instance?.proxy,ctx => {
      if (ticket !== generation || !active.value) return
      canvas = ctx
      frames.schedule()
    })
  })
}
onMounted(mountCanvas)
onBeforeUnmount(resetCanvas)
// #ifdef APP-ANDROID && VUE3-VAPOR
useNativeGlassReturn(() => {
  paused = false
  mountCanvas()
}, () => {
  paused = true
  generation++
  frames.cancel()
  held.value = false
  fingerId = undefined
})
// #endif
watch(active,mountCanvas,{flush:'post'})
watch([() => props.modelValue,() => props.checkedColor,square,unit,() => palette?.value],() => {
  if (canvas || nativeLens.value) frames.schedule()
},{flush:'post'})
type Contact = { touches:ArrayLike<SwitchFinger> }
function pressCheck(event:Contact) {
  if ((!canvas && !nativeLens.value) || held.value || props.disabled || event.touches.length !== 1) return
  held.value = true
  fingerId = event.touches[0].identifier
  reduced = bindGlass('', '', false) === 0
  moveCheck(event)
}
function moveCheck(event:Contact) {
  if (!held.value) return
  const finger = switchFinger(event.touches,fingerId)
  if (!finger) return
  light.touch(nativeLens.value ? lensId : canvasId,unit.value,finger.clientX,finger.clientY)
  frames.schedule()
}
function releaseCheck(event?:Contact) {
  if (!held.value || (event && fingerId!==undefined && switchFinger(event.touches,fingerId))) return
  held.value = false
  fingerId = undefined
  light.release()
  frames.schedule()
}
watch(() => props.disabled, disabled => {
  if (disabled) releaseCheck()
  if (canvas || nativeLens.value) frames.schedule()
})
// #endif
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view
    :class="indicatorOnly ? 'mobile-checkbox__decoration' : disabled ? 'mobile-action mobile-checkbox mobile-action--disabled' : 'mobile-action mobile-checkbox'"
    :style="choiceStyle"
    :aria-hidden="indicatorOnly || undefined"
    :role="indicatorOnly ? undefined : 'checkbox'"
    :aria-label="ariaLabel"
    :aria-checked="indicatorOnly ? undefined : modelValue"
    :aria-describedby="ariaDescribedby"
    :aria-invalid="ariaInvalid"
    :tabindex="indicatorOnly ? undefined : disabled ? -1 : 0"
    :aria-disabled="disabled || undefined"
    :hover-class="indicatorOnly || disabled || painted ? 'none' : 'mobile-action--pressed'"
    @touchstart="pressCheck" @touchmove="moveCheck" @touchend="releaseCheck" @touchcancel="releaseCheck"
    @click="toggle"
    @keydown="preventActionKey"
    @keyup="activateButtonKey"
  >
    <view :id="indicatorId" class="mobile-checkbox__native-host" :class="{ 'mobile-checkbox__native-host--standalone': indicatorOnly }" aria-hidden="true"
      :style="{ width:size, height:size, marginRight:workbench ? '8px' : undefined }">
      <view
        class="mobile-checkbox__native-indicator"
        :class="{ 'mobile-checkbox__native-indicator--lens': glass && !modelValue && !painted, 'mobile-checkbox__native-indicator--checked': modelValue, 'mobile-checkbox__native-indicator--square': square }"
        :style="{ width: size, height: size, borderRadius: square && unit ? unit * 30 + 'px' : undefined, opacity: painted ? 0 : 1, backgroundColor: modelValue ? checkedColor : undefined, borderColor: modelValue ? checkedColor : idleColor }"
        aria-hidden="true"
      >
        <MobileCheckMark v-if="modelValue && centeredMarks" :size="iconSize || size" :color="checkInk" />
        <MobileIcon v-else-if="modelValue" name="check" :size="iconSize || size" :color="checkInk" />
      </view>
      <!-- #ifdef APP-ANDROID -->
      <view v-if="active && nativeLens" :id="lensId" :flatten="false" class="mobile-checkbox__canvas" aria-hidden="true" :style="lensBounds" />
      <!-- #endif -->
      <canvas v-if="active && !nativeLens" :id="canvasId" type="2d" class="mobile-checkbox__canvas" aria-hidden="true" :style="lensBounds" />
    </view>
    <view v-if="workbench" class="mobile-checkbox__label" :style="{ opacity:pressOpacity }"><slot /></view>
    <slot v-else />
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <button
    class="mobile-action mobile-checkbox"
    :class="{ 'mobile-checkbox--workbench': workbench }"
    role="checkbox"
    :aria-label="ariaLabel"
    :aria-checked="modelValue"
    :aria-describedby="ariaDescribedby"
    :aria-invalid="ariaInvalid"
    :disabled="disabled || undefined"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="disabled || undefined"
    hover-class="mobile-action--pressed"
    @click="toggle"
    @keydown="checkboxKeydown"
    @keyup="checkboxKeyup"
  >
    <!-- #ifndef APP -->
    <view class="mobile-checkbox__indicator" :data-check-shape="shape" :data-react-activation="reactActivation ? 'indicator' : undefined"
      :style="{ '--mobile-checkbox-size': size, '--glass-checked': checkedColor }" aria-hidden="true">
      <!-- #ifdef MP-WEIXIN -->
      <view v-if="active" class="mobile-checkbox__track" :id="indicatorId"
        @touchstart="pressCheck" @touchmove="moveCheck" @touchend="releaseCheck" @touchcancel="releaseCheck">
        <canvas :id="canvasId" class="mobile-checkbox__canvas" type="2d"
          :style="{ width:180*unit+'px', height:260*unit+'px', left:-40*unit+'px', top:-40*unit+'px', opacity:painted ? 1 : 0 }" />
      </view>
      <!-- #endif -->
      <view v-if="centeredMarks" class="mobile-checkbox__circle" :class="{ 'mobile-checkbox__square': square, 'mobile-checkbox__circle--painted':painted }"
        :style="{ backgroundColor: modelValue ? checkedColor || 'var(--mobile-workspace-accent)' : 'transparent', borderColor: modelValue ? 'transparent' : idleColor || 'var(--mobile-workspace-muted)' }">
        <MobileCheckMark v-if="modelValue" :size="iconSize || size" :color="checkInk" />
      </view>
      <wd-checkbox v-else
        :model-value="modelValue"
        :type="shape"
        :readonly="true"
        :checked-color="checkedColor"
        :unchecked-color="idleColor"
        :custom-style="`--wot-checkbox-icon-size:${iconSize || size};pointer-events:none;`"
      />
    </view>
    <!-- #endif -->
    <slot />
  </button>
  <!-- #endif -->
</template>

<style scoped>
/* #ifndef APP */
.mobile-checkbox {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  align-self: flex-start;
  gap: var(--mobile-checkbox-gap, 10px);
  flex: 0 1 auto;
  min-width: 48px;
  min-height: var(--mobile-checkbox-min-height, 48px);
  padding: 0;
  background: transparent;
}
.mobile-checkbox--workbench { gap: 8px; min-height: 44px; }
.mobile-checkbox__indicator { position:relative;
  display: grid;
  place-items: center;
  width: var(--mobile-checkbox-size);
  height: var(--mobile-checkbox-size);
  flex: 0 0 var(--mobile-checkbox-size);
  pointer-events: none;
}
/* #ifdef H5 */
.mobile-action.mobile-checkbox:has([data-glass-track]) {
  /* uni-button clips the cap's overhang at the start of the label. */
  overflow: visible;
}
/* The React control and its label are visually separate. Keep the whole
   row clickable, but only light the cap and draw keyboard focus around it. */
.mobile-action.mobile-checkbox:has([data-react-activation]):is(:active,.mobile-action--pressed):not([aria-disabled="true"]) {
  opacity: 1;
}
.mobile-action.mobile-checkbox:has([data-react-activation]):focus-visible { outline: none; }
.mobile-checkbox:focus-visible .mobile-checkbox__indicator[data-react-activation] {
  outline: 2px solid #3291ff;
  outline-offset: 2px;
  border-radius: 50%;
}
.mobile-checkbox:focus-visible .mobile-checkbox__indicator[data-react-activation][data-check-shape="square"] {
  border-radius: 30%;
}
/* #endif */
/* #ifdef MP-WEIXIN */
.mobile-checkbox__track {
  position:absolute; left:0; top:0; width:100%; height:100%; z-index:1; pointer-events:auto;
}
.mobile-checkbox__canvas { position:absolute; pointer-events:none; }
.mobile-checkbox__circle--painted { opacity:0; }
.mobile-checkbox__track + .mobile-checkbox__circle {
  box-shadow:inset 0 1px 2px var(--glass-edge),0 2px 6px rgba(20,24,36,.13);
}
/* #endif */
.mobile-checkbox__circle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  border-style: solid;
  border-width: 1px;
  border-radius: 50%;
  min-width: 0;
  min-height: 0;
}
/* #ifdef H5 */
/* The renderer uses the actual pointer target to position the press light.
   Keep clicks bubbling to the row, and leave disabled controls unlit. */
.mobile-checkbox:not([aria-disabled="true"]) .mobile-checkbox__indicator[data-glass-track] { pointer-events:auto; }
.mobile-checkbox__indicator[data-glass-track] .mobile-checkbox__circle { opacity:0; pointer-events:none; }
/* #endif */
.mobile-checkbox__circle.mobile-checkbox__square { border-radius:30%; }
.mobile-checkbox[aria-checked="true"] .mobile-checkbox__circle { border-width: 0; }
/* #ifdef H5 */
@media (forced-colors: active) {
  .mobile-action.mobile-checkbox[aria-disabled="true"] { opacity: 1; }
  .mobile-checkbox__circle {
    forced-color-adjust: none;
    color: CanvasText;
    border-color: currentColor !important;
    background-color: Canvas !important;
  }
  .mobile-checkbox[aria-disabled="true"] .mobile-checkbox__circle { color: GrayText; }
  .mobile-checkbox[aria-checked="true"] .mobile-checkbox__circle { background-color: currentColor !important; }
  .mobile-checkbox__circle :deep(.mark-stroke) { background-color: Canvas !important; }
}
/* #endif */
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.mobile-checkbox {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  align-self: flex-start;
  flex-shrink: 1;
  min-width: 48px;
  min-height: var(--mobile-checkbox-min-height, 48px);
  padding: 0;
  border-width: 0;
  background-color: transparent;
}
/* The glass extends past the row as well as the indicator, even at rest. */
.mobile-checkbox { overflow: visible; }
.mobile-checkbox__native-host {
  position: relative;
  overflow: visible;
  flex-shrink: 0;
  margin-right: var(--mobile-checkbox-gap, 10px);
}
.mobile-checkbox__decoration { flex-shrink:0; overflow:visible; }
.mobile-checkbox__native-host--standalone { margin-right:0; }
.mobile-checkbox__label { flex-shrink:1; min-width:0; }
.mobile-checkbox__canvas { position:absolute; pointer-events:none; }
.mobile-checkbox__native-indicator {
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-width: 1px;
  border-style: solid;
  border-color: #98a3b5;
  border-radius: 50px;
}
/* Remain legible while the 2D canvas is starting or unavailable. */
.mobile-checkbox__native-indicator--lens {
  background-color: var(--mobile-glass-track, #c6c5c9);
  border-color: var(--mobile-glass-panel-edge, #98a3b5);
  box-shadow: 0 2px 4px rgba(16,24,40,.16);
}
.mobile-checkbox__native-indicator--square { border-radius: 4px; }
.mobile-checkbox__native-indicator--checked {
  border-color: var(--mobile-workspace-accent, #4f46e5);
  background-color: var(--mobile-workspace-accent, #4f46e5);
}
/* #endif */
/* #ifdef MP-WEIXIN */
.mobile-checkbox.mobile-action[disabled] { background-color: transparent; }
/* #endif */
</style>

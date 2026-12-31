<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import MobileCheckMark from '../MobileCheckMark/index.vue'
import { activateButtonKey, preventActionKey } from '../../../utils/forms/action-keyboard'
// #ifdef APP && VUE3-VAPOR
import MobileIcon from '../../base/MobileIcon/index.vue'
// #endif
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
import { getCurrentInstance, onBeforeUnmount, onMounted, watch } from 'vue'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { openTrackCanvas, paintCheck, trackLight } from '../../../utils/glass/native/native-glass-tracks'
import { stepCheck } from '../../../utils/glass/render/glass-track-optics'
import { switchFinger, type SwitchFinger } from '../../../utils/glass/models/glass-switch-model'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  modelValue: boolean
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
const canvasId = indicatorId + '-canvas'
const palette = inject(systemInsetsKey, null)
const unit = computed(() => /^\d+(?:\.\d+)?px$/.test(props.indicatorSize) ? parseFloat(props.indicatorSize)/100 : 0)
const active = computed(() => glass.value && unit.value > 0)
const fill = { x:Number(props.modelValue), v:0 }
const pressure = { x:0, v:0 }
const light = trackLight()
const frames = createFrameScheduler(draw)
let canvas:CanvasRenderingContext2D | undefined
let held = false, reduced = false, last = 0, generation = 0
let fingerId:number | undefined
function draw() {
  if (!canvas || !active.value) return
  const now = Date.now()
  const dt = last ? Math.max(0,Math.min(1/30,(now-last)/1000)) : 1/60
  const moving = stepCheck(fill,pressure,Number(props.modelValue),held,dt,reduced || !!props.disabled)
  const glowing = light.step(held,reduced || !!props.disabled,dt)
  try {
    painted.value = paintCheck(canvas,unit.value,fill.x,pressure.x,square.value,
      props.checkedColor || '',palette?.value,light)
  } catch {
    painted.value = false
    canvas = undefined
    return
  }
  last = moving || glowing ? now : 0
  if (last) frames.schedule()
}
function resetCanvas() {
  generation++
  frames.cancel()
  canvas = undefined
  painted.value = held = false
  fingerId = undefined
  last = 0
  light.release()
  light.step(false,true,0)
}
function mountCanvas() {
  resetCanvas()
  if (!active.value) return
  const ticket = generation
  openTrackCanvas(canvasId,instance?.proxy,ctx => {
    if (ticket !== generation || !active.value) return
    canvas = ctx
    reduced = bindGlass(indicatorId,canvasId,false) === 0
    stepCheck(fill,pressure,Number(props.modelValue),false,0,true)
    frames.schedule()
  })
}
onMounted(mountCanvas)
onBeforeUnmount(resetCanvas)
watch(active,mountCanvas,{flush:'post'})
watch([() => props.modelValue,() => props.checkedColor,square,unit,() => palette?.value],() => {
  if (canvas) frames.schedule()
},{flush:'post'})
type Contact = { touches:ArrayLike<SwitchFinger> }
function pressCheck(event:Contact) {
  if (!canvas || held || props.disabled || event.touches.length !== 1) return
  held = true
  fingerId = event.touches[0].identifier
  reduced = bindGlass(indicatorId,canvasId,false) === 0
  moveCheck(event)
}
function moveCheck(event:Contact) {
  if (!held) return
  const finger = switchFinger(event.touches,fingerId)
  if (!finger) return
  light.touch(canvasId,unit.value,finger.clientX,finger.clientY)
  frames.schedule()
}
function releaseCheck(event?:Contact) {
  if (!held || (event && fingerId!==undefined && switchFinger(event.touches,fingerId))) return
  held = false
  fingerId = undefined
  light.release()
  frames.schedule()
}
watch(() => props.disabled, disabled => {
  if (disabled) releaseCheck()
  if (canvas) frames.schedule()
})
// #endif
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view
    :class="indicatorOnly ? 'mobile-checkbox__decoration' : disabled ? 'mobile-action mobile-checkbox mobile-action--disabled' : 'mobile-action mobile-checkbox'"
    :aria-hidden="indicatorOnly || undefined"
    :role="indicatorOnly ? undefined : 'checkbox'"
    :aria-label="ariaLabel"
    :aria-checked="indicatorOnly ? undefined : modelValue"
    :aria-describedby="ariaDescribedby"
    :aria-invalid="ariaInvalid"
    :tabindex="indicatorOnly ? undefined : disabled ? -1 : 0"
    :aria-disabled="disabled || undefined"
    :hover-class="indicatorOnly || disabled ? 'none' : 'mobile-action--pressed'"
    @touchstart="pressCheck" @touchmove="moveCheck" @touchend="releaseCheck" @touchcancel="releaseCheck"
    @click="toggle"
    @keydown="preventActionKey"
    @keyup="activateButtonKey"
  >
    <view :id="indicatorId" class="mobile-checkbox__native-host" :class="{ 'mobile-checkbox__native-host--standalone': indicatorOnly }" aria-hidden="true"
      :style="{width:indicatorSize,height:indicatorSize}">
      <view
        class="mobile-checkbox__native-indicator"
        :class="{ 'mobile-checkbox__native-indicator--lens': glass && !modelValue && !painted, 'mobile-checkbox__native-indicator--checked': modelValue, 'mobile-checkbox__native-indicator--square': square }"
        :style="{ width: indicatorSize, height: indicatorSize, borderRadius: square && unit ? unit * 30 + 'px' : undefined, opacity: painted ? 0 : 1, backgroundColor: modelValue ? checkedColor : undefined, borderColor: modelValue ? checkedColor : uncheckedColor }"
        aria-hidden="true"
      >
        <MobileCheckMark v-if="modelValue && centeredMarks" :size="iconSize || indicatorSize" :color="checkInk" />
        <MobileIcon v-else-if="modelValue" name="check" :size="iconSize || indicatorSize" :color="checkInk" />
      </view>
      <canvas v-if="active" :id="canvasId" type="2d" class="mobile-checkbox__canvas" aria-hidden="true"
        :style="{width:180*unit+'px', height:260*unit+'px', left:-40*unit+'px', top:-40*unit+'px', opacity:painted ? 1 : 0}" />
    </view>
    <slot />
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <button
    class="mobile-action mobile-checkbox"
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
      :style="{ '--mobile-checkbox-size': indicatorSize, '--glass-checked': checkedColor }" aria-hidden="true">
      <!-- #ifdef MP-WEIXIN -->
      <view v-if="active" class="mobile-checkbox__track" :id="indicatorId"
        @touchstart="pressCheck" @touchmove="moveCheck" @touchend="releaseCheck" @touchcancel="releaseCheck">
        <canvas :id="canvasId" class="mobile-checkbox__canvas" type="2d"
          :style="{ width:180*unit+'px', height:260*unit+'px', left:-40*unit+'px', top:-40*unit+'px', opacity:painted ? 1 : 0 }" />
      </view>
      <!-- #endif -->
      <view v-if="centeredMarks" class="mobile-checkbox__circle" :class="{ 'mobile-checkbox__square': square, 'mobile-checkbox__circle--painted':painted }"
        :style="{ backgroundColor: modelValue ? checkedColor || 'var(--mobile-workspace-accent)' : 'transparent', borderColor: modelValue ? 'transparent' : uncheckedColor || 'var(--mobile-workspace-muted)' }">
        <MobileCheckMark v-if="modelValue" :size="iconSize || indicatorSize" :color="checkInk" />
      </view>
      <wd-checkbox v-else
        :model-value="modelValue"
        :type="shape"
        :readonly="true"
        :checked-color="checkedColor"
        :unchecked-color="uncheckedColor"
        :custom-style="`--wot-checkbox-icon-size:${iconSize || indicatorSize};pointer-events:none;`"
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
/* #ifdef APP-HARMONY */
/* The glass extends past the row as well as the indicator, even at rest. */
.mobile-checkbox { overflow: visible; }
/* #endif */
.mobile-checkbox__native-host {
  position: relative;
  overflow: visible;
  flex-shrink: 0;
  margin-right: var(--mobile-checkbox-gap, 10px);
}
.mobile-checkbox__decoration { flex-shrink:0; overflow:visible; }
.mobile-checkbox__native-host--standalone { margin-right:0; }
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

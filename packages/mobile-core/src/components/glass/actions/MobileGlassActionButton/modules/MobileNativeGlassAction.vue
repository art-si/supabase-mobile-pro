<script setup lang="ts">
import { computed, getCurrentInstance, inject, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import MobileAction from '../../../../actions/MobileAction/index.vue'
import MobileGlassRim from '../../../surfaces/MobileGlassRim/index.vue'
import { createFrameScheduler } from '../../../../../utils/layout/frame-scheduler'
import { bindGlass } from '../../../../../utils/glass/render/glass-binding'
import { pressShadow } from '../../../../../utils/glass/motion/glass-button-motion'
import { glassGrowth } from '../../../../../utils/glass/models/glass-growth'
import { PRESS, stepSpring } from '../../../../../utils/glass/models/glass-switch-model'
import { strokeImage } from '../../../../../utils/glass/native/native-glass-glyph'
import { useNativeGlassPress } from '../../../../../composables/glass/controls/native-glass-press'
import { beginTrack, openTrackCanvas } from '../../../../../utils/glass/native/native-glass-tracks'
import { bezierEase } from '../../../../../utils/glass/native/native-glass-wave'
import { systemInsetsKey } from '../../../../../composables/layout/system-insets'

const props = defineProps<{
  caption:string; state:'idle'|'pending'|'success'; glass:boolean; touched:boolean
  disabled?:boolean; fit?:boolean; fill?:string; ink?:string
}>()
const emit = defineEmits<{ action:[] }>()
const theme = inject(systemInsetsKey, null)
const fill = computed(() => props.fill || theme?.value['--mobile-workspace-accent'] || '#155dfc')
const ink = computed(() => props.ink || theme?.value['--mobile-workspace-on-accent'] || '#ffffff')
// Both rims sample the same pigment as their own local surface.
provide(systemInsetsKey, computed(() => ({ ...theme?.value, '--mobile-workspace-accent':fill.value })))
const busy = computed(() => props.state !== 'idle')
const visible = ref(true)
const owner = getCurrentInstance()!
const id = 'glass-action-' + owner.uid
const { pressStyle, gleam, startPress, movePress, endPress, cancelPress } = useNativeGlassPress(
  () => visible.value && props.glass && !props.disabled && !busy.value, () => true, () => true)

// The large action has a 48px cap, a 12px gap and 18px beyond the label.
// Pressing joins the glass before activation. Only a state change closes the spacer.
const ease = bezierEase(.2, .8, .2, 1)
const easeOut = bezierEase(0, 0, .58, 1)
const clamp = (n:number) => Math.max(0, Math.min(1, n))
const frame = createFrameScheduler(render)
const joint = { x:Number(busy.value), v:0 }
const lift = { x:0, v:0 }
const joined = ref(joint.x)
const spacer = ref(joint.x)
const pulse = ref(0)
const age = ref(Infinity)
const width = ref(0)
const rim = ref(0)
let fromWidth = 0, toWidth = 0, fromSpacer = spacer.value, hostWidth = 0
let last = 0, entered = -Infinity, spinStart = 0, pressed = false, moving = false, animated = false
const letters = computed(() => Array.from(props.caption))
const entrance = computed(() => 250 + 10 * Math.max(0, letters.value.length - 1))
// Keep contextual shaping and multilingual line breaks intact in business labels.
const spelling = computed(() => props.fit && age.value < entrance.value && /^[\x20-\x7e]{1,40}$/.test(props.caption))
const style = computed(() => ({
  opacity:props.disabled ? .4 : 1,
  transform:pressStyle.value?.transform || 'scale(' + (1 + pulse.value * (glassGrowth(hostWidth, true) - 1)) + ')'
}))
const surface = computed(() => ({
  backgroundColor:fill.value,
  boxShadow:props.glass ? pressStyle.value?.boxShadow || pressShadow(48, pulse.value) : 'none'
}))
function measure(suffix:string) {
  const host = uni as unknown as {getElementById?:(id:string)=>{getBoundingClientRect:()=>{width:number}}|null}
  return host.getElementById?.(id + suffix)?.getBoundingClientRect().width || 0
}

// Paint only the 18px glyph. Keep one image as a fallback where Canvas2D
// is unavailable, without decoding a new SVG on every frame of a request.
const painted = ref(false)
let ctx:CanvasRenderingContext2D | undefined
let revision = 0
const glyph = computed(() => {
  const color = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(ink.value) ? ink.value : '#ffffff'
  if (props.state === 'pending') return strokeImage('M21 12a9 9 0 1 1-6.22-8.56', color, 2.5)
  if (props.state === 'success') return strokeImage('M4.5 12.75l6 6 9-13.5', color, 2.5)
  return strokeImage('M4 12h14m-7-7 7 7-7 7', color, 2)
})
function paint() {
  if (!ctx || !busy.value || !visible.value) return
  try {
    const u = beginTrack(ctx, 24, 24, 2.25)
    if (!u) { painted.value = false; return }
    ctx.beginPath()
    ctx.strokeStyle = ink.value
    ctx.lineWidth = 2.5 * u
    ctx.lineCap = ctx.lineJoin = 'round'
    if (props.state === 'pending') {
      const a = animated ? (Date.now() - spinStart) / 800 * 2 * Math.PI : 0
      ctx.arc(12*u, 12*u, 9*u, a, a + 1.6 * Math.PI)
    } else {
      const length = Math.hypot(6, 6)
      const distance = easeOut(clamp(age.value / 540)) * (length + Math.hypot(9, 13.5))
      const first = Math.min(distance / length, 1)
      const second = age.value >= 540 ? 1 : Math.max(0, distance - length) / Math.hypot(9, 13.5)
      ctx.moveTo(4.5*u, 12.75*u)
      ctx.lineTo((4.5+6*first)*u, (12.75+6*first)*u)
      if (second) ctx.lineTo((10.5+9*second)*u, (18.75-13.5*second)*u)
    }
    ctx.stroke()
    painted.value = true
  } catch { painted.value = false; ctx = undefined }
}
function openGlyph() {
  const current = ++revision
  ctx = undefined
  painted.value = false
  if (busy.value && visible.value) openTrackCanvas(id + '-glyph', owner.proxy, context => {
    if (current !== revision || !visible.value) return
    ctx = context
    paint()
    if (animated && props.state === 'pending') frame.schedule()
  })
}
function render() {
  if (!visible.value) return
  const now = Date.now(), dt = last ? Math.max(0, (now - last) / 1000) : 1/60
  last = now
  age.value = animated ? Math.max(0, now - entered) : Infinity
  const target = Number(pressed || busy.value)
  const pulseHold = props.state === 'success' && age.value < Math.max(540, entrance.value) + 600
  if (!animated) {
    joint.x = target
    joint.v = lift.x = lift.v = 0
  }
  const joining = animated && stepSpring(joint, target, target ? 13 : 5, target ? .7 : .72, dt)
  const growing = animated && stepSpring(lift, Number(pulseHold), PRESS.omega, PRESS.zeta, dt)
  joined.value = clamp(joint.x)
  pulse.value = lift.x
  const t = ease(clamp(age.value / 300))
  spacer.value = fromSpacer + (Number(busy.value) - fromSpacer) * t
  width.value = fromWidth && toWidth && age.value < 300 ? fromWidth + (toWidth - fromWidth) * t : 0
  const sizing = joining || age.value < 300
  if (moving && !sizing) rim.value++
  moving = sizing
  if (props.state === 'pending' || age.value < 540 + dt*1000) paint()
  if (animated && (sizing || growing || pulseHold || age.value < entrance.value || (props.state === 'pending' && ctx))) {
    frame.schedule()
  } else last = 0
}
function enter(change:boolean) {
  frame.cancel()
  if (!visible.value) return
  pressed = false
  last = 0
  animated = visible.value && props.glass && bindGlass('', '', false) !== 0
  const animateLabel = change && animated && props.touched
  spinStart = Date.now()
  entered = animateLabel ? spinStart : -Infinity
  fromSpacer = animateLabel ? spacer.value : Number(busy.value)
  fromWidth = animateLabel ? width.value || toWidth : 0
  toWidth = props.fit ? measure('-label') : 0
  hostWidth = measure('-body')
  if (!animateLabel) {
    joint.x = Number(busy.value)
    joint.v = lift.x = lift.v = 0
    rim.value++
  }
  render()
  openGlyph()
}
function down(event:Parameters<typeof startPress>[0]) {
  if (event.touches.length !== 1) return release(true)
  if (!visible.value || busy.value || props.disabled || !props.glass) return
  startPress(event)
  animated = bindGlass('', '', false) !== 0
  pressed = animated
  if (pressed) frame.schedule()
}
function release(cancelled:boolean) {
  if (cancelled) cancelPress()
  else endPress()
  if (pressed) { pressed = false; frame.schedule() }
}
function stop() {
  visible.value = pressed = false
  frame.cancel()
  revision++
  ctx = undefined
  cancelPress()
}
onMounted(() => enter(false))
watch([() => props.state, () => props.caption], () => enter(true), { flush:'post' })
watch([() => props.glass, () => props.disabled], () => enter(false), { flush:'post' })
watch(ink, paint)
onPageHide(stop)
onPageShow(() => { if (!visible.value) { visible.value = true; enter(false) } })
onBeforeUnmount(stop)
</script>

<template>
  <MobileAction class="native-action" :block="!fit" :aria-label="caption" :aria-busy="state==='pending'"
    :disabled="disabled || busy" :native-hover-class="glass?'none':undefined" :data-state="state" :style="style"
    @touchstart="down" @touchmove="movePress" @touchend="release(false)" @touchcancel="release(true)" @click="emit('action')">
    <view v-if="joined<1" class="action-drop" :style="{...surface,opacity:Math.min(1,2*(1-joined))}" aria-hidden="true">
      <MobileGlassRim v-if="glass" action tinted :gleam="gleam" />
    </view>
    <view class="action-plate" :style="{...surface,right:60*(1-joined)+'px'}" aria-hidden="true">
      <MobileGlassRim v-if="glass" :key="rim" action tinted :gleam="gleam" />
    </view>
    <view :id="id+'-body'" class="action-content" :class="{'action-block':!fit}" :style="{paddingRight:(78-36*spacer)+'px'}">
      <view class="action-clip" :style="width ? {width:width+'px'} : {}">
        <text :id="id+'-label'" class="action-label" :class="{'action-fit':fit}"
          :style="{color:ink,opacity:spelling ? 0 : 1}" aria-live="polite">{{caption}}</text>
        <view v-if="spelling" class="action-letters" aria-hidden="true">
          <text v-for="(letter,i) in letters" :key="i" class="action-label"
            :style="{color:ink,opacity:ease(clamp((age-i*10)/250))}">{{letter===' '?'\u00a0':letter}}</text>
        </view>
      </view>
    </view>
    <view class="action-icon" :style="{right:3*spacer+'px',opacity:easeOut(clamp(age/250))}" aria-hidden="true">
      <slot v-if="!busy" name="icon"><image class="action-image" :src="glyph" /></slot>
      <view v-else class="action-image">
        <canvas :id="id+'-glyph'" type="2d" class="action-image" />
        <image v-if="!painted" class="action-fallback" :src="glyph" />
      </view>
    </view>
  </MobileAction>
</template>

<style scoped>
.native-action { position:relative; align-self:center; align-items:center; justify-content:center; flex-shrink:0; min-height:48px; }
.action-drop { position:absolute; right:0; top:50%; margin-top:-24px; width:48px; height:48px; border-radius:24px; }
.action-plate { position:absolute; left:0; top:0; bottom:0; border-radius:24px; }
.action-content { box-sizing:border-box; flex-direction:row; align-items:center; justify-content:center; min-height:48px; padding-left:24px; }
.action-block { width:100%; }
.action-clip { flex-direction:row; align-items:center; justify-content:center; overflow:hidden; flex-shrink:1; }
.action-label { font-size:15px; line-height:22px; font-weight:600; text-align:center; }
.action-fit { flex-shrink:0; }
.action-letters { position:absolute; flex-direction:row; top:0; }
.action-icon { position:absolute; top:50%; margin-top:-24px; width:48px; height:48px; align-items:center; justify-content:center; }
.action-image { width:18px; height:18px; }
.action-fallback { position:absolute; left:0; top:0; width:18px; height:18px; }
</style>

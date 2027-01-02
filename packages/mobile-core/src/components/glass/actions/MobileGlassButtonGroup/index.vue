<script setup lang="ts">
import MobileGlassIcon from '../MobileGlassIcon/index.vue'
import type { GlassGlyph } from '../../../../utils/glass/render/glass-glyphs'
import type { MobileIconName } from '../../../../assets/icons/icons'
import MobileAction from '../../../actions/MobileAction/index.vue'
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../surfaces/MobileGlassRim/index.vue'
// #endif
import { inject, onBeforeUnmount, ref } from 'vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
const glass = useControlGlass()
const props = withDefaults(defineProps<{ label:string; loop?:boolean; items:readonly { id:string; label:string; ariaLabel?:string; icon?:MobileIconName; glyph?:GlassGlyph; showLabel?:boolean; compactIcon?:boolean; reveal?:boolean; separator?:boolean; static?:boolean; disabled?:boolean; pressed?:boolean }[]; vertical?:boolean; material?:'clear'|'tinted'; size?:'sm'|'md'|'lg'; nativeButtonKeys?:boolean }>(),{ loop:true })
defineEmits<{ action:[id:string] }>()
const nested = inject('mobile-glass-toolbar',false)
// #ifdef APP && VUE3-VAPOR
import { computed, getCurrentInstance, watch } from 'vue'
import { onPageHide } from '@dcloudio/uni-app'
import { useNativeGlassPress } from '../../../../composables/glass/controls/native-glass-press'
import { createFrameScheduler } from '../../../../utils/layout/frame-scheduler'
import { bezierEase } from '../../../../utils/glass/native/native-glass-wave'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'

// GlassButtonGroup's item box sits inside the shared rim. Keep the older
// full-width controls on their own path unless the caller asks for a size.
const dimensions = {
  sm:{ height:28, inset:2, pad:12, gap:6, font:13, icon:14 },
  md:{ height:32, inset:4, pad:14, gap:8, font:14, icon:16 },
  lg:{ height:40, inset:4, pad:18, gap:8, font:15, icon:18 }
}
type Item = (typeof props.items)[number]
const dim = computed(() => dimensions[props.size ?? 'md'])
const palette = inject(systemInsetsKey,null)
const dark = computed(() => props.material !== 'tinted' && palette?.value['--mobile-glass-track']==='#34353b')
const ink = computed(() => dark.value ? '#ffffff' : '#171717')
const { pressStyle, gleam, startPress, movePress, endPress, cancelPress } = useNativeGlassPress(
  () => !!props.size && glass.value, () => false, () => props.material==='tinted',
  // GlassButtonGroup scales only the shadow of a stack, preserving its full press geometry.
  () => props.vertical ? .35 : 1)
const body = computed(() => {
  const { height, inset } = dim.value
  const clear = props.material !== 'tinted'
  return {
    padding:inset+'px', borderRadius:props.vertical ? (height/2+inset)+'px' : '999px',
    borderWidth:clear ? '1px' : '0px',
    backdropFilter:clear && glass.value ? 'blur(12px)' : 'none',
    backgroundColor:props.material==='tinted' ? '#ffffff' : dark.value
      ? glass.value ? 'rgba(255,255,255,.1)' : '#262626'
      : glass.value ? 'rgba(255,255,255,.6)' : '#ffffff',
    ...pressStyle.value
  }
})
const separator = computed(() => props.vertical
  ? { height:'1px', margin:'2px 10px', backgroundColor:ink.value }
  : { width:'1px', height:dim.value.height/2+'px', margin:'0 2px', backgroundColor:ink.value })

const TOUCH_HOLD = 1200
const ease = bezierEase(.4,0,.6,1)
const prefix = 'glass-group-' + getCurrentInstance()!.uid + '-'
const words = ref<Record<string,{ width:number; open:number }>>({})
const closing = new Map<string,ReturnType<typeof setTimeout>>()
const moving = new Map<string,{ start:number; from:number; to:number }>()
const clock = createFrameScheduler(render)
const reveals = (item:Item) => !!(item.reveal && item.icon && !item.showLabel && !item.static)
function render() {
  const now = Date.now()
  for (const [id, curve] of moving) {
    const u = (now-curve.start)/320
    words.value[id].open = curve.from + (curve.to-curve.from)*ease(u)
    if (u>=1) moving.delete(id)
  }
  if (moving.size) clock.schedule()
}
function turn(item:Item, show:boolean, hold=false) {
  if (!reveals(item) || item.disabled) return
  const { id } = item
  clearTimeout(closing.get(id))
  closing.delete(id)
  if (hold) {
    closing.set(id,setTimeout(() => turn(item,false),TOUCH_HOLD))
    return
  }
  const state = words.value[id] ??= { width:0, open:0 }
  if (show && !state.width) {
    // The actual text is laid out at its natural width inside the clipping
    // view. Read it before the press changes the scale of the whole group.
    const host = uni as unknown as { getElementById?:(id:string)=>{ getBoundingClientRect:()=>{width:number} }|null }
    state.width = host.getElementById?.(prefix+id)?.getBoundingClientRect().width ?? 0
  }
  const to = Number(show)
  if (moving.get(id)?.to===to) return
  moving.delete(id)
  if (!state.width || state.open===to || bindGlass('','',false)===0) {
    words.value[id].open = to
  } else {
    moving.set(id,{start:Date.now(),from:state.open,to})
    clock.schedule()
  }
}
function resetWords() {
  clock.cancel()
  moving.clear()
  closing.forEach(timer => clearTimeout(timer))
  closing.clear()
  words.value={}
}
watch(() => [props.size,...props.items.filter(reveals).map(item => [item.id,item.label,item.disabled].join(':'))].join('|'),resetWords)
onPageHide(resetWords)
onBeforeUnmount(resetWords)
function wordStyle(item:Item) {
  const state=words.value[item.id]
  const p=state?.open ?? 0
  const width=state?.width ? (state.width+dim.value.gap)*p+'px' : p ? 'auto' : '0px'
  return { width,opacity:p }
}
function itemStyle(item:Item) {
  const d=dim.value
  const iconOnly=item.icon && !item.showLabel && !item.static
  const pad = reveals(item) ? (words.value[item.id]?.open ?? 0)*d.pad
    : iconOnly && item.compactIcon ? 0 : d.pad
  return { minWidth:d.height+'px',height:d.height+'px',paddingLeft:pad+'px',paddingRight:pad+'px',
    borderRadius:d.height/2+'px',opacity:item.disabled ? .4 : item.static ? .7 : 1 }
}
function labelStyle(item:Item) {
  return { fontSize:dim.value.font+'px', marginLeft:(item.icon ? dim.value.gap : 0)+'px', color:ink.value }
}
// #endif
// #ifdef H5
import { onMounted } from 'vue'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
import { bindGlassToolbar } from '../../../../utils/glass/web/controls/web-glass-toolbar'
const toolbar = ref<ElementTarget>()
let release:(()=>void) | undefined
onMounted(() => {
  const host = elementOf(toolbar.value)
  if (host && !nested) release = bindGlassToolbar(host,() => props.loop !== false)
})
onBeforeUnmount(() => release?.())
// #endif
</script>
<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view v-if="size" class="glass-native" :class="{'glass-native--vertical':vertical,'glass-native--lit':glass}"
    :style="body" :role="nested ? 'group' : 'toolbar'" :aria-label="label"
    :aria-orientation="nested ? undefined : vertical ? 'vertical' : 'horizontal'"
    @touchstart="startPress" @touchmove="movePress" @touchend="endPress" @touchcancel="cancelPress">
    <MobileGlassRim v-if="glass" action field :tinted="material==='tinted'" :gleam="gleam" :style="{borderRadius:body.borderRadius}" />
    <template v-for="(item,index) in items" :key="item.id">
      <view v-if="index && item.separator" class="glass-native__rule" :class="{'glass-native__rule--stacked':vertical}"
        :style="separator" role="separator" :aria-orientation="vertical ? 'horizontal' : 'vertical'" />
      <view v-if="item.static" class="glass-native__item" :style="itemStyle(item)">
        <MobileGlassIcon v-if="item.icon" :glyph="item.glyph" :name="item.icon" :size="dim.icon+'px'" :color="ink" />
        <text class="glass-native__text glass-native__text--static" :style="labelStyle(item)">{{ item.label }}</text>
      </view>
      <view v-else class="glass-native__slot" @touchstart="turn(item,true)" @touchend="turn(item,false,true)" @touchcancel="turn(item,false)">
        <MobileAction class="glass-native__item" :style="itemStyle(item)" :disabled="item.disabled" :wrap="false"
          :native-button-keys="nativeButtonKeys" native-hover-class="none"
          :aria-label="item.ariaLabel || item.label" :aria-pressed="item.pressed"
          @focus="turn(item,true)" @blur="turn(item,false)" @click="$emit('action',item.id)">
          <MobileGlassIcon v-if="item.icon" :glyph="item.glyph" :name="item.icon" :size="dim.icon+'px'" :color="ink" />
          <view v-if="reveals(item)" class="glass-native__word" :style="wordStyle(item)" aria-hidden="true">
            <text :id="prefix+item.id" class="glass-native__text" :style="labelStyle(item)">{{item.label}}</text>
          </view>
          <text v-else-if="!item.icon || item.showLabel" class="glass-native__text" :style="labelStyle(item)">{{item.label}}</text>
        </MobileAction>
      </view>
    </template>
  </view>
  <template v-else>
  <!-- #endif -->
  <view ref="toolbar" :data-material="material" class="glass-buttons" :class="{ 'glass-buttons--vertical': vertical, 'glass-buttons--lit':glass, 'glass-buttons--clear':glass && material === 'clear', 'glass-buttons--sized':size, 'glass-buttons--sm':size==='sm', 'glass-buttons--md':size==='md' }" :role="nested ? 'group' : 'toolbar'" :aria-label="label"
    :aria-orientation="nested ? undefined : vertical ? 'vertical' : 'horizontal'">
    <!-- #ifdef APP-HARMONY -->
    <MobileGlassRim v-if="glass" field :tinted="material === 'tinted'" />
    <!-- #endif -->
    <template v-for="(item,index) in items" :key="item.id">
      <view v-if="index && (item.separator ?? !size)" class="glass-buttons__rule" role="separator" :aria-orientation="vertical ? 'horizontal' : 'vertical'" />
      <view v-if="item.static" class="glass-buttons__item glass-buttons__item--static">
        <MobileGlassIcon v-if="item.icon" :glyph="item.glyph" :name="item.icon" :size="size==='sm' ? '14px' : size==='md' ? '16px' : '18px'" />
        <text class="glass-buttons__text">{{ item.label }}</text>
      </view>
      <MobileAction v-else wrap class="glass-buttons__item" :class="{'glass-buttons__item--icon': (item.icon || item.glyph) && !item.showLabel, 'glass-buttons__item--compact': item.compactIcon && item.icon && !item.showLabel, 'glass-buttons__item--reveal': size && item.reveal && item.icon && !item.showLabel}" :disabled="item.disabled"
      :native-button-keys="nativeButtonKeys" :aria-label="item.ariaLabel || item.label" :aria-pressed="item.pressed" @click="$emit('action',item.id)">
      <MobileGlassIcon v-if="item.icon" :glyph="item.glyph" :name="item.icon" :size="size ? size==='lg' ? '18px' : size==='md' ? '16px' : '14px' : '20px'" aria-hidden="true" />
      <!-- #ifdef H5 -->
      <view v-if="size && item.reveal && item.icon && !item.showLabel" class="glass-buttons__word" aria-hidden="true"><text>{{ item.label }}</text></view>
      <!-- #endif -->
      <text v-if="!item.icon || item.showLabel" class="glass-buttons__text" :class="{ 'glass-buttons__text--active':item.pressed, 'glass-buttons__text--paired':item.icon && item.showLabel }">{{ item.label }}</text>
      </MobileAction>
    </template>
  </view>
  <!-- #ifdef APP && VUE3-VAPOR -->
  </template>
  <!-- #endif -->
</template>
<style scoped>
.glass-buttons { display:flex; flex-direction:row; align-items:stretch; background-color:var(--mobile-workspace-surface); border-radius:24px; }
.glass-buttons--vertical { flex-direction:column; }
.glass-buttons--lit { box-shadow:0 2px 8px rgba(0,0,0,.09); }
/* #ifdef APP-HARMONY */
.glass-buttons--lit { position:relative; background-color:var(--mobile-workspace-canvas, #ececf1); }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.glass-native { position:relative; flex-shrink:0; align-self:center; flex-direction:row; align-items:center; border-style:solid; border-color:transparent; }
.glass-native--vertical { flex-direction:column; align-items:stretch; }
.glass-native--lit { box-shadow:0 1px 3px rgba(0,0,0,.1); }
.glass-native__item { box-sizing:border-box; flex-shrink:0; flex-direction:row; align-items:center; justify-content:center; background-color:transparent; }
.glass-native__slot { flex-shrink:0; }
.glass-native__rule { flex-shrink:0; align-self:center; opacity:.2; }
.glass-native__rule--stacked { align-self:stretch; }
.glass-native__text { flex-shrink:0; line-height:20px; font-weight:600; }
.glass-native__text--static { font-weight:500; }
.glass-native__word { overflow:hidden; flex-direction:row; align-items:center; flex-shrink:0; }
.glass-buttons__item { display:flex; box-sizing:border-box; flex-direction:row; align-items:center; justify-content:center; flex:1; min-width:0; min-height:46px; padding:0 6px; border-radius:22px; background-color:transparent; }
.glass-buttons--clear { border:1px solid var(--mobile-workspace-line); box-shadow:0 1px 3px rgba(0,0,0,.1); }
.glass-buttons__rule { flex-shrink:0; align-self:center; width:1px; height:16px; background-color:var(--mobile-workspace-ink); opacity:.2; }
.glass-buttons__text--paired { margin-left:4px; flex-shrink:1; min-width:0; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-buttons__item.mobile-action { display:flex; flex-direction:row; align-items:center; justify-content:center; flex:1; min-width:0; min-height:46px; padding:6px; border-radius:22px; background-color:transparent; }
/* #endif */
.glass-buttons__text { font-weight:550; font-size:var(--mobile-type-label,14px); color:var(--mobile-workspace-ink); }
.glass-buttons__text--active { color:var(--mobile-workspace-accent); }
/* #ifdef H5 */
.glass-buttons__item.mobile-action:disabled { background:transparent; }
.glass-buttons--lit { box-shadow:var(--lens-rim),0 3px 10px var(--glass-shade,#12142817); }
.glass-buttons--lit.glass-buttons--sized:not(.glass-buttons--vertical) { border-radius:999px; }
.glass-buttons--lit.glass-buttons--sized:not([data-material="clear"]) {
  --mobile-workspace-surface:var(--glass-group-fill,#fff);
  --mobile-workspace-ink:var(--glass-group-ink,#171717);
  color:var(--mobile-workspace-ink);
}
.glass-buttons--lit[data-material="clear"] {
  border:1px solid rgb(0 0 0 / 10%); background:rgb(255 255 255 / 60%); color:#171717;
  backdrop-filter:blur(12px); box-shadow:0 1px 3px rgb(0 0 0 / 10%);
}
:global(.mobile-appearance-dark .glass-buttons--lit[data-material="clear"]) {
  border-color:rgb(255 255 255 / 15%); color:white; background-color:rgb(255 255 255 / 10%);
}
/* Body portals inherit the sheet palette without a page theme ancestor.
   Keep the label legible when motion or WebGL painting is disabled. */
.mobile-sheet .glass-buttons--lit[data-material="clear"]:not([data-glass-paint]) {
  color: var(--mobile-workspace-ink);
  border-color: var(--mobile-workspace-line);
  background: var(--lens-panel, var(--mobile-workspace-surface));
}
.glass-buttons--lit[data-material="clear"][data-glass-paint] { border-color:transparent; background:transparent; }
.glass-buttons--sized { --item:40px; --pad:18px; --font:15px; padding:4px; width:fit-content; box-sizing:border-box; }
.glass-buttons--md { --item:32px; --pad:14px; --font:14px; }
.glass-buttons--sm { --item:28px; --pad:12px; --font:13px; padding:2px; }
.glass-buttons--sized .glass-buttons__item {
  box-sizing:border-box; display:flex; align-items:center; justify-content:center; gap:8px;
  min-height:var(--item); height:var(--item); min-width:var(--item); flex:none;
  padding:0 var(--pad); margin:0; color:inherit; font-size:var(--font); font-weight:600;
}
.glass-buttons--sm .glass-buttons__item { gap:6px; }
.glass-buttons--sized .glass-buttons__item--static { font-weight:500; }
.glass-buttons__item.mobile-action[aria-disabled="true"] { pointer-events:none; opacity:.4; }
.glass-buttons__item.mobile-action:focus-visible { outline:2px solid #3291ff; outline-offset:-2px; }
.glass-buttons--vertical.glass-buttons--sm { border-radius:16px; }
.glass-buttons--vertical.glass-buttons--md { border-radius:20px; }
.glass-buttons--sized .glass-buttons__item--compact.mobile-action { padding-inline:0; }
.glass-buttons--sized .glass-buttons__item--reveal.mobile-action {
  --reveal:var(--glass-open,0);
  gap:0; padding-inline:calc(var(--pad) * var(--reveal));
}
.glass-buttons--sized .glass-buttons__item--reveal.mobile-action[data-revealed] { --reveal:1; }
.glass-buttons__word { display:block; overflow:hidden; width:calc(var(--word-width,0px) * var(--reveal)); opacity:var(--reveal); white-space:nowrap; interpolate-size:numeric-only; }
.glass-buttons__word > * { display:block; width:max-content; padding-inline-start:8px; }
.glass-buttons--sm .glass-buttons__word > * { padding-inline-start:6px; }
@media (prefers-reduced-motion:no-preference) {
  .glass-buttons--sized .glass-buttons__item--reveal.mobile-action { transition:padding 320ms cubic-bezier(.4,0,.6,1); }
  .glass-buttons__word { transition:width 320ms cubic-bezier(.4,0,.6,1),opacity 320ms cubic-bezier(.4,0,.6,1); }
}
.glass-buttons__item--static { opacity:.7; }
.glass-buttons--sized .glass-buttons__text { font:inherit; color:inherit; }
.glass-buttons__rule { align-self:center; width:1px; height:16px; background:currentColor; opacity:.2; }
.glass-buttons--sized .glass-buttons__rule { margin:0 2px; height:calc(var(--item) / 2); }
.glass-buttons--vertical .glass-buttons__rule { width:calc(100% - 20px); height:1px; margin:2px 0; }
.glass-buttons:not(.glass-buttons--sized) .glass-buttons__item.mobile-action:active { background:var(--lens-tint); }
/* A sized group has a single pressed surface. Its labels and icons move with that surface. */
.glass-buttons--sized .glass-buttons__item.mobile-action:not([aria-disabled="true"]):not(:disabled):is(:active,.mobile-action--pressed) {
  opacity:1;
  --mobile-reaction-transform:none;
}
@media (prefers-reduced-motion:no-preference) {
  .glass-buttons--lit { transition:scale .21s var(--lens-curve,ease-out); }
  .glass-buttons--lit:not([data-glass-paint]):active { scale:1.025 1.08; }
}
/* #endif */
</style>

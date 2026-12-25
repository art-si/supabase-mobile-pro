<script setup lang="ts">
import MobileGlassIcon from './MobileGlassIcon.vue'
import type { GlassGlyph } from '../glass-glyphs'
import type { MobileIconName } from '../icons'
import MobileAction from './MobileAction.vue'
// #ifdef APP-HARMONY
import MobileGlassRim from './MobileGlassRim.vue'
// #endif
import { inject, ref } from 'vue'
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()
const props = withDefaults(defineProps<{ label:string; loop?:boolean; items:readonly { id:string; label:string; ariaLabel?:string; icon?:MobileIconName; glyph?:GlassGlyph; showLabel?:boolean; reveal?:boolean; separator?:boolean; static?:boolean; disabled?:boolean; pressed?:boolean }[]; vertical?:boolean; material?:'clear'|'tinted'; size?:'sm'|'md'|'lg'; nativeButtonKeys?:boolean }>(),{ loop:true })
defineEmits<{ action:[id:string] }>()
const nested = inject('mobile-glass-toolbar',false)
// #ifdef H5
import { onBeforeUnmount, onMounted } from 'vue'
import { elementOf, type ElementTarget } from '../form-focus'
import { bindGlassToolbar } from '../web-glass-toolbar'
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
  <view ref="toolbar" :data-material="material" class="glass-buttons" :class="{ 'glass-buttons--vertical': vertical, 'glass-buttons--lit':glass, 'glass-buttons--sized':size, 'glass-buttons--sm':size==='sm', 'glass-buttons--md':size==='md' }" :role="nested ? 'group' : 'toolbar'" :aria-label="label"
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
      <MobileAction v-else wrap class="glass-buttons__item" :class="{'glass-buttons__item--icon': (item.icon || item.glyph) && !item.showLabel, 'glass-buttons__item--reveal': size && item.reveal && item.icon && !item.showLabel}" :disabled="item.disabled"
      :native-button-keys="nativeButtonKeys" :aria-label="item.ariaLabel || item.label" :aria-pressed="item.pressed" @click="$emit('action',item.id)">
      <MobileGlassIcon v-if="item.icon" :glyph="item.glyph" :name="item.icon" :size="size ? size==='lg' ? '18px' : size==='md' ? '16px' : '14px' : '20px'" aria-hidden="true" />
      <!-- #ifdef H5 -->
      <view v-if="size && item.reveal && item.icon && !item.showLabel" class="glass-buttons__word" aria-hidden="true"><text>{{ item.label }}</text></view>
      <!-- #endif -->
      <text v-if="!item.icon || item.showLabel" class="glass-buttons__text" :class="{ 'glass-buttons__text--active':item.pressed }">{{ item.label }}</text>
      </MobileAction>
    </template>
  </view>
</template>
<style scoped>
.glass-buttons { display:flex; flex-direction:row; align-items:stretch; background-color:var(--mobile-workspace-surface); border-radius:24px; }
.glass-buttons--vertical { flex-direction:column; }
.glass-buttons--lit { box-shadow:0 2px 8px rgba(0,0,0,.09); }
/* #ifdef APP-HARMONY */
.glass-buttons--lit { position:relative; background-color:var(--mobile-workspace-canvas, #ececf1); }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.glass-buttons__item { display:flex; flex-direction:row; align-items:center; justify-content:center; flex:1; min-width:0; min-height:46px; padding:6px; border-radius:22px; background-color:transparent; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-buttons__item.mobile-action { display:flex; flex-direction:row; align-items:center; justify-content:center; flex:1; min-width:0; min-height:46px; padding:6px; border-radius:22px; background-color:transparent; }
/* #endif */
.glass-buttons__text { font-weight:550; font-size:var(--mobile-type-label,14px); color:var(--mobile-workspace-ink); }
.glass-buttons__text--active { color:var(--mobile-workspace-accent); }
/* #ifdef H5 */
.glass-buttons__item.mobile-action:disabled { background:transparent; }
.glass-buttons--lit { box-shadow:var(--lens-rim),0 3px 10px var(--glass-shade,#12142817); }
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
.glass-buttons__item.mobile-action:active { background:var(--lens-tint); }
@media (prefers-reduced-motion:no-preference) {
  .glass-buttons--lit { transition:scale .21s var(--lens-curve,ease-out); }
  .glass-buttons--lit:not([data-glass-paint]):active { scale:1.025 1.08; }
}
/* #endif */
</style>

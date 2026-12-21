<script setup lang="ts">
import MobileGlassIcon from './MobileGlassIcon.vue'
import type { GlassGlyph } from '../glass-glyphs'
import type { MobileIconName } from '../icons'
import MobileAction from './MobileAction.vue'
import { computed, ref } from 'vue'
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()
const props = defineProps<{ label:string; items:readonly { id:string; label:string; icon?:MobileIconName; glyph?:GlassGlyph; showLabel?:boolean; separator?:boolean; static?:boolean; disabled?:boolean; pressed?:boolean }[]; vertical?:boolean; size?:'sm'|'md'|'lg' }>()
defineEmits<{ action:[id:string] }>()
const focused = ref('')
const tab = computed(() => props.items.find(item => item.id === focused.value && !item.disabled && !item.static)?.id ??
  props.items.find(item => !item.disabled && !item.static)?.id)
function move(event: KeyboardEvent) {
  // #ifdef H5
  const keys = props.vertical ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight']
  if (![...keys,'Home','End'].includes(event.key)) return
  const buttons = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.glass-buttons__item:not(.glass-buttons__item--static):not([aria-disabled="true"],:disabled)'))
  if (!buttons.length) return
  const index = buttons.indexOf(document.activeElement as HTMLElement)
  event.preventDefault()
  const target = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
    (index + (event.key === keys[0] ? -1 : 1) + buttons.length) % buttons.length
  buttons[target]?.focus()
  // #endif
}
</script>
<template>
  <view class="glass-buttons" :class="{ 'glass-buttons--vertical': vertical, 'glass-buttons--lit':glass, 'glass-buttons--sized':size, 'glass-buttons--sm':size==='sm', 'glass-buttons--md':size==='md' }" role="toolbar" :aria-label="label"
    :aria-orientation="vertical ? 'vertical' : 'horizontal'" @keydown="move">
    <template v-for="(item,index) in items" :key="item.id">
      <view v-if="index && (item.separator ?? !size)" class="glass-buttons__rule" aria-hidden="true" />
      <view v-if="item.static" class="glass-buttons__item glass-buttons__item--static">
        <MobileGlassIcon v-if="item.icon" :glyph="item.glyph" :name="item.icon" size="18px" />
        <text class="glass-buttons__text">{{ item.label }}</text>
      </view>
      <MobileAction v-else wrap class="glass-buttons__item" :class="{'glass-buttons__item--icon': (item.icon || item.glyph) && !item.showLabel}" :disabled="item.disabled"
      :tabindex="tab === item.id ? 0 : -1" @focus="focused = item.id"
      :aria-label="item.label" :aria-pressed="item.pressed" @click="$emit('action',item.id)">
      <MobileGlassIcon v-if="item.icon" :glyph="item.glyph" :name="item.icon" :size="size ? size==='lg' ? '18px' : size==='md' ? '16px' : '14px' : '20px'" aria-hidden="true" />
      <text v-if="!item.icon || item.showLabel" class="glass-buttons__text" :class="{ 'glass-buttons__text--active':item.pressed }">{{ item.label }}</text>
      </MobileAction>
    </template>
  </view>
</template>
<style scoped>
.glass-buttons { display:flex; flex-direction:row; align-items:stretch; background-color:var(--mobile-workspace-surface); border-radius:24px; }
.glass-buttons--vertical { flex-direction:column; }
.glass-buttons--lit { box-shadow:0 2px 8px rgba(0,0,0,.09); }
.glass-buttons__item.mobile-action { display:flex; flex-direction:row; align-items:center; justify-content:center; flex:1; min-width:0; min-height:46px; justify-content:center; align-items:center; padding:6px; border-radius:22px; background-color:transparent; }
.glass-buttons__text { font-weight:550; font-size:var(--mobile-type-label,14px); color:var(--mobile-workspace-ink); }
.glass-buttons__text--active { color:var(--mobile-workspace-accent); }
/* #ifdef H5 */
.glass-buttons__item.mobile-action:disabled { background:transparent; }
.glass-buttons--lit { box-shadow:var(--lens-rim),0 3px 10px var(--glass-shade,#12142817); }
.glass-buttons--sized { --item:40px; --pad:18px; --font:15px; padding:4px; width:fit-content; box-sizing:border-box; }
.glass-buttons--md { --item:32px; --pad:14px; --font:14px; }
.glass-buttons--sm { --item:28px; --pad:12px; --font:13px; padding:2px; }
.glass-buttons--sized .glass-buttons__item {
  box-sizing:border-box; display:flex; align-items:center; justify-content:center; gap:8px;
  min-height:var(--item); height:var(--item); min-width:var(--item); flex:none;
  padding:0 var(--pad); margin:0; color:inherit; font-size:var(--font); font-weight:600;
}
.glass-buttons--sized .glass-buttons__item--icon { padding:0 var(--pad); }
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

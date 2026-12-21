<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MobileIconName } from '../icons'
import MobileAction from './MobileAction.vue'
import type { GlassGlyph } from '../glass-glyphs'
import MobileGlassIcon from './MobileGlassIcon.vue'
import MobileIcon from './MobileIcon.vue'
import MobileBottomSheet from './MobileBottomSheet.vue'

type MenuItem = { id:string; label:string; icon?:MobileIconName; glyph?:GlassGlyph; group?:string; shortcut?:string; separator?:boolean; disabled?:boolean; destructive?:boolean; checked?:boolean; radio?:boolean; children?:MenuItem[] }
const props = defineProps<{ triggerId:string; label:string; mode:'dropdown'|'popover'|'menu'; over?:'center'; align?:'center'|'end'; side?:'left'|'right'|'top'|'bottom'; menuWidth?:number; iconOnly?:boolean; customTrigger?:boolean; items?:readonly MenuItem[] }>()
const emit = defineEmits<{ select:[id:string] }>()
const open = defineModel<boolean>({ default:false })
const parent = ref<MenuItem>()
const centered = computed(() => props.mode === 'dropdown' && props.over === 'center')
const opening = computed(() => props.mode === 'popover' || centered.value ? 'morph' : props.mode === 'dropdown' ? 'stretch' : 'grow')
const rows = computed(() => parent.value?.children ?? props.items ?? [])
function choose(row: MenuItem) {
  if (row.disabled) return
  if (row.children?.length) { parent.value = row; return }
  emit('select',row.id)
  if (row.checked === undefined) open.value = false
}
</script>
<template>
  <view class="glass-menu">
    <MobileAction :id="triggerId" class="glass-menu__trigger" :class="{ 'glass-menu__trigger--round':iconOnly || (mode === 'menu' && !customTrigger) }" :aria-label="label" wrap :aria-expanded="open" :data-mobile-popup="opening" :data-glass-align="align" :data-side="side" :data-menu-width="menuWidth" :data-dropdown="mode === 'dropdown' ? (over || 'below') : undefined"
      :aria-controls="open ? triggerId + '-panel' : undefined" @click="open = true">
      <slot name="trigger">
      <MobileGlassIcon v-if="mode === 'menu'" name="menu" glyph="Ellipsis" size="18px" />
      <MobileIcon v-if="mode === 'popover'" name="clock" size="19px" />
      <!-- #ifdef H5 -->
      <text v-if="opening === 'morph'" class="glass-menu__title" :aria-label="label">
        <text v-for="(letter,index) in Array.from(label)" :key="index" data-glass-char="" aria-hidden="true"
          :style="{ '--glass-c':index }">{{ letter }}</text>
      </text>
      <text v-else-if="mode !== 'menu'" class="glass-menu__title">{{ label }}</text>
      <!-- #endif -->
      <!-- #ifndef H5 -->
      <text v-if="mode !== 'menu'" class="glass-menu__title" :class="{ 'glass-menu__title--clock': mode === 'popover', 'glass-menu__title--dropdown': mode === 'dropdown' }">{{ label }}</text>
      <!-- #endif -->
      <MobileGlassIcon v-if="mode === 'dropdown'" name="chevron-down" glyph="ChevronDown" size="18px" style="opacity:.6" />
      </slot>
    </MobileAction>
    <MobileBottomSheet v-model="open" :title="parent?.label || label" :close-label="'关闭' + label"
      compact-title root-portal anchored material="glass" :trigger-id="triggerId" :dialog-id="triggerId + '-panel'"
      :initial-focus="mode === 'popover' ? '.mobile-sheet__close' : '.glass-menu__option:not([aria-disabled=true])'"
      :opening="opening"
      :body-height="mode === 'popover' ? undefined : Math.max(1,rows.length + (parent ? 1 : 0))*50 + 12"
      @after-leave="parent = undefined">
      <view class="glass-menu__list" :class="{ 'glass-menu__list--popover':mode === 'popover' }">
        <slot />
        <MobileAction v-if="parent" block variant="link" @click="parent = undefined">返回上一级</MobileAction>
        <template v-for="(row,index) in rows" :key="row.id">
        <view v-if="row.separator || (index && (row.group || (row.destructive && !rows[index-1].destructive)))" class="glass-menu__separator" role="separator" />
        <text v-if="row.group" class="glass-menu__group">{{ row.group }}</text>
        <MobileAction variant="row" class="glass-menu__option" :class="{ 'glass-menu__option--popover': mode === 'popover', 'glass-menu__option--danger': row.destructive }" block wrap
          data-glass-item="" :style="{ '--glass-i':index }"
          :disabled="row.disabled" :aria-pressed="row.checked" @click="choose(row)">
          <MobileGlassIcon v-if="row.icon && row.glyph" :name="row.icon" :glyph="row.glyph" size="16px" :class="{ 'glass-menu__title--danger':row.destructive }" />
          <MobileIcon v-else-if="row.icon" :name="row.icon" size="16px" :color="row.destructive ? 'var(--glass-danger,#e7000b)' : ''" />
          <text class="glass-menu__title glass-menu__title--row" :class="{ 'glass-menu__title--danger': row.destructive, 'glass-menu__title--leading': !!row.icon, 'glass-menu__title--trailing': !!row.children?.length || !!row.checked }">{{ row.label }}</text>
          <text v-if="row.shortcut" class="glass-menu__shortcut">{{ row.shortcut }}</text>
          <view v-if="row.radio && row.checked" aria-hidden="true" class="glass-menu__dot" />
          <MobileIcon v-else-if="row.children?.length || row.checked" :name="row.checked ? 'check' : 'chevron'" size="18px" />
        </MobileAction>
        </template>
      </view>
    </MobileBottomSheet>
  </view>
</template>
<style scoped>
.glass-menu__dot { width:8px; height:8px; border-radius:4px; background-color:var(--mobile-workspace-ink); }
.glass-menu__group { display:flex; padding:6px 12px; font-size:13px; font-weight:600; color:var(--mobile-workspace-muted); }
.glass-menu__shortcut { font-size:12px; color:var(--mobile-workspace-muted); }
.glass-menu__trigger.mobile-action,.glass-menu__option.mobile-action { display:flex; flex-direction:row; align-items:center; justify-content:space-between; min-height:48px; padding:8px 14px; border-radius:22px; }
.glass-menu { display:flex; flex-direction:column; align-items:center; }
.glass-menu__trigger.mobile-action { align-self:center; justify-content:center; padding:0 24px; border-radius:24px; background-color:var(--mobile-workspace-surface); box-shadow:0 2px 7px rgba(0,0,0,.08); }
.glass-menu__trigger--round.mobile-action { width:48px; padding:0; }
.glass-menu__title--row { flex:1; }
.glass-menu__list { padding:4px 8px 8px; }
.glass-menu__list--popover { padding:4px 18px 18px; }
.glass-menu__option.mobile-action { min-height:44px; border-radius:14px; }
/* #ifdef APP && VUE3-VAPOR */
.glass-menu__title--clock { margin-left:9px; }
.glass-menu__title--dropdown { margin-right:9px; }
.glass-menu__title--leading { margin-left:10px; }
.glass-menu__title--trailing { margin-right:10px; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-menu__trigger.mobile-action { gap:9px; }
.glass-menu__option.mobile-action { gap:10px; }
/* #endif */
.glass-menu__option--popover.mobile-action { margin-top:6px; border-radius:22px; background-color:var(--mobile-workspace-search-surface); }
.glass-menu__title { color:var(--mobile-workspace-ink); font-weight:550; font-size:var(--mobile-type-body,16px); }
.glass-menu__separator { height:1px; margin:4px 14px; background-color:var(--mobile-workspace-line); }
.glass-menu__title--danger { color:var(--glass-danger,#e7000b); }
/* #ifdef H5 */
.glass-menu__trigger.mobile-action { gap:8px; }
.glass-menu__trigger .glass-menu__title { font-size:15px; font-weight:500; }
.glass-menu__trigger[data-dropdown] .glass-menu__title { font-weight:600; }
.glass-menu__trigger[data-mobile-popup="morph"]:not([data-dropdown]) { padding-inline:20px; }
.mobile-sheet-frame--menu .glass-menu__list { padding:6px; }
.mobile-sheet-frame--menu .glass-menu__group { padding:6px 14px; line-height:16px; font-size:12px; font-weight:500; color:var(--mobile-workspace-ink); opacity:.55; }
.mobile-sheet-frame--menu .glass-menu__shortcut { font-size:15px; line-height:20px; font-weight:500; color:var(--mobile-workspace-ink); }
.mobile-sheet-frame--menu .glass-menu__option.mobile-action {
  min-height:40px; padding:8px 14px; border-radius:16px;
}
.mobile-sheet-frame--menu .glass-menu__title--row { font-size:15px; line-height:20px; font-weight:500; }
.mobile-sheet-frame--menu .glass-menu__option:is(:active,:focus-visible) { background:color-mix(in srgb,currentColor 10%,transparent); }
.mobile-sheet-frame--menu .glass-menu__list--popover { padding:4px 16px 16px; }
.mobile-sheet-frame--menu .glass-menu__option--popover.mobile-action {
  gap:8px; border-radius:20px; padding:8px 20px;
  background-color:color-mix(in srgb,var(--mobile-workspace-ink) 10%,transparent);
}
.mobile-sheet-frame--menu .glass-menu__option--popover .glass-menu__title--row { font-size:14px; font-weight:600; }
.mobile-sheet-frame--menu [data-glass-tone="dark"] .glass-menu__list { --glass-danger:#ff6467; }
/* #endif */
</style>

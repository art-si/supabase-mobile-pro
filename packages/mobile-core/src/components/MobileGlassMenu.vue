<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import type { MobileIconName } from '../icons'
import MobileAction from './MobileAction.vue'
import type { GlassGlyph } from '../glass-glyphs'
import MobileGlassIcon from './MobileGlassIcon.vue'
import MobileIcon from './MobileIcon.vue'
import MobileBottomSheet from './MobileBottomSheet.vue'

type MenuItem = { id:string; label:string; icon?:MobileIconName; glyph?:GlassGlyph; group?:string; shortcut?:string; separator?:boolean; disabled?:boolean; destructive?:boolean; checked?:boolean; radio?:boolean; children?:MenuItem[] }
const props = defineProps<{ triggerId:string; label:string; panelTitle?:string; description?:string; mode:'dropdown'|'popover'|'menu'|'sheet'; nativeHosted?:boolean; over?:'center'; align?:'center'|'end'; side?:'left'|'right'|'top'|'bottom'; menuWidth?:number; iconOnly?:boolean; tinted?:boolean; customTrigger?:boolean; items?:readonly MenuItem[] }>()
const emit = defineEmits<{ select:[id:string] }>()
const open = defineModel<boolean>({ default:false })
// Vapor presents menus at the bottom, so use the sheet's grip and snap points.
const sheetSurface = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return true
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return props.mode === 'sheet'
  // #endif
})
const path = ref<string[]>([])
const closing = ref<number>()
let hoverTimer: ReturnType<typeof setTimeout> | undefined
function cancelHover() { clearTimeout(hoverTimer) }
onBeforeUnmount(cancelHover)
watch(open,shown => {
  cancelHover()
  if (shown) {
    path.value = []
    closing.value = undefined
  }
})
function hoverBranch(event: PointerEvent, row: MenuItem, depth:number) {
  cancelHover()
  if (event.pointerType !== 'mouse' || !row.children?.length) return
  hoverTimer = setTimeout(() => { if (open.value) choose(row,depth) }, 160)
}
const centered = computed(() => props.mode === 'dropdown' && props.over === 'center')
const opening = computed(() => props.mode === 'popover' || centered.value ? 'morph' : props.mode === 'dropdown' ? 'stretch' : 'grow')
// Keep the parent mounted and each submenu in its own focus / back layer.
// Resolve by id on every update so live checkmarks never use a stale snapshot.
function branchId(depth:number, index:number) {
  return props.triggerId + '-branch-' + depth + '-' + index
}
const layers = computed(() => {
  const result = [{ anchor:props.triggerId, title:props.panelTitle || props.label, rows:props.items ?? [] }]
  for (const [depth,id] of path.value.entries()) {
    const rows = result[depth].rows
    const index = rows.findIndex(item => item.id === id)
    const row = rows[index]
    if (!row?.children?.length || row.disabled) break
    result.push({ anchor:branchId(depth,index), title:row.label, rows:row.children })
  }
  return result
})
function closeLayer(depth:number) {
  if (depth) closing.value = depth
  else open.value = false
}
function afterLeave(depth:number) {
  if (depth === closing.value || (!depth && !open.value)) {
    path.value = path.value.slice(0,Math.max(0,depth-1))
    closing.value = undefined
  }
}
function choose(row:MenuItem, depth:number) {
  cancelHover()
  if (row.disabled) return
  if (row.children?.length) {
    closing.value = undefined
    path.value = [...path.value.slice(0,depth),row.id]
    return
  }
  emit('select',row.id)
  if (row.checked === undefined) open.value = false
}
function navigate(event:KeyboardEvent, depth:number) {
  // #ifdef H5
  if (event.key === 'ArrowLeft' && depth) {
    event.preventDefault()
    closeLayer(depth)
    return
  }
  // uni-app wraps event.target in metadata on H5.
  const target = document.activeElement
  if (!(target instanceof HTMLElement)) return
  const buttons = Array.from(target.closest('.glass-menu__list')?.querySelectorAll<HTMLElement>('.glass-menu__option') ?? [])
  const index = buttons.indexOf(target)
  if (index < 0) return
  const rows = layers.value[depth].rows
  if (event.key === 'ArrowRight' && rows[index].children?.length) {
    event.preventDefault()
    choose(rows[index],depth)
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    for (let n=1;n<=rows.length;n++) {
      const next = (index + n*step + rows.length) % rows.length
      if (!rows[next].disabled) { buttons[next]?.focus(); break }
    }
  }
  // #endif
}
</script>
<template>
  <view class="glass-menu">
    <MobileAction v-if="mode !== 'sheet'" :id="triggerId" :data-glass-fill="tinted ? '' : undefined" class="glass-menu__trigger" :class="{ 'glass-menu__trigger--round':iconOnly || (mode === 'menu' && !customTrigger) }" :aria-label="label" wrap :aria-expanded="open" :data-mobile-popup="opening" :data-glass-align="align" :data-side="side" :data-menu-width="menuWidth" :data-dropdown="mode === 'dropdown' ? (over || 'below') : undefined"
      :aria-controls="open ? triggerId + '-panel' : undefined" @click="open = true">
      <slot name="trigger">
      <MobileGlassIcon v-if="mode === 'menu'" name="menu" glyph="Ellipsis" size="18px" />
      <MobileGlassIcon v-if="mode === 'popover'" name="clock" glyph="AlarmClock" size="16px" />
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
    <MobileBottomSheet v-for="(layer,depth) in layers" :key="layer.anchor" :model-value="open && (closing===undefined || depth < closing)"
      :title="layer.title" :close-label="depth ? '返回上一级' : '关闭' + label"
      compact-title root-portal :anchored="!sheetSurface" material="glass"
      :native-hosted="nativeHosted" :resizable="sheetSurface"
      :fit-height="sheetSurface ? 120 + 50 * layer.rows.length + (depth === 0 && description ? 48 : 0) : undefined"
      :trigger-id="sheetSurface ? undefined : layer.anchor" :dialog-id="layer.anchor + '-panel'"
      initial-focus=".glass-menu__option:not([aria-disabled=true])"
      :opening="depth ? 'grow' : opening" :z-index="40+depth"
      :body-height="mode === 'popover' || sheetSurface ? undefined : Math.max(1,layer.rows.length)*50 + 12"
      @update:model-value="closeLayer(depth)" @after-leave="afterLeave(depth)">
      <view class="glass-menu__list" :class="{ 'glass-menu__list--sheet':sheetSurface, 'glass-menu__list--popover':mode === 'popover' }" @keydown="navigate($event,depth)">
        <text v-if="depth===0 && description" class="glass-menu__description">{{ description }}</text>
        <slot v-if="depth===0" />
        <template v-for="(row,index) in layer.rows" :key="row.id">
        <view v-if="row.separator || (index && (row.group || (row.destructive && !layer.rows[index-1].destructive)))" class="glass-menu__separator" role="separator" />
        <text v-if="row.group" class="glass-menu__group">{{ row.group }}</text>
        <MobileAction variant="row" class="glass-menu__option" :class="{ 'glass-menu__option--sheet':sheetSurface, 'glass-menu__option--popover': mode === 'popover', 'glass-menu__option--danger': row.destructive }" block wrap
          :id="row.children?.length ? branchId(depth,index) : undefined" :data-glass-branch="row.children?.length ? 'true' : undefined"
          :aria-expanded="row.children?.length ? path[depth]===row.id : undefined" :aria-controls="path[depth]===row.id ? branchId(depth,index)+'-panel' : undefined"
          :data-glass-item="mode === 'popover' ? undefined : ''" :data-glass-pick="mode === 'popover' ? '' : undefined" :style="{ '--glass-i':index }"
          @pointerenter="hoverBranch($event,row,depth)" @pointerleave="cancelHover"
          :disabled="row.disabled" :aria-pressed="row.checked" @click="choose(row,depth)">
          <MobileGlassIcon v-if="row.icon && row.glyph" :name="row.icon" :glyph="row.glyph" size="16px" :class="{ 'glass-menu__title--danger':row.destructive }" />
          <MobileIcon v-else-if="row.icon" :name="row.icon" :size="sheetSurface ? '20px' : '16px'" :color="row.destructive ? 'var(--glass-danger,#e7000b)' : ''" />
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
.glass-menu__list--sheet { padding: 6px 12px 16px; }
/* #ifdef APP && VUE3-VAPOR */
.glass-menu__option--sheet { min-height: 50px; border-radius: 16px; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-menu__option--sheet.mobile-action { min-height: 50px; border-radius: 16px; text-align: left; }
.glass-menu__option--sheet:active { background-color:var(--mobile-workspace-accent-surface); }
/* #endif */
.glass-menu__description { color:var(--mobile-workspace-ink); font-size:14px; line-height:22px; margin-bottom:6px; }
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
.glass-menu__trigger[data-mobile-popup="morph"]:not([data-dropdown]) { padding-inline:20px; border:1px solid transparent; box-sizing:border-box; }
.glass-menu__list--sheet { padding-inline: max(12px, var(--mobile-safe-left, 0px)) max(12px, var(--mobile-safe-right, 0px)); }
.glass-menu__list--sheet .glass-menu__option:is(:active,:focus-visible) { background: var(--glass-option-highlight); }
@media (hover:hover) {
  .glass-menu__list--sheet .glass-menu__option:hover:not([aria-disabled="true"]) { background:var(--glass-option-highlight); }
}
@media (prefers-reduced-motion:no-preference) {
  .glass-menu__list--sheet .glass-menu__option { transition: background-color .15s, scale .15s; }
  .glass-menu__list--sheet .glass-menu__option:active:not([aria-disabled="true"]) { scale:.98; }
}
.mobile-sheet-frame--menu .glass-menu__list { padding:6px; }
.mobile-sheet-frame--menu .glass-menu__list[data-glass-list] {
  margin:6px;
  padding:0;
  font-size:15px;
}
.mobile-sheet-frame--menu .glass-menu__group { padding:6px 14px; line-height:16px; font-size:12px; font-weight:500; color:var(--mobile-workspace-ink); opacity:.55; }
.mobile-sheet-frame--menu .glass-menu__shortcut { font-size:15px; line-height:20px; font-weight:500; color:var(--mobile-workspace-ink); }
.mobile-sheet-frame--menu .glass-menu__option.mobile-action {
  min-height:var(--mobile-glass-menu-row,40px); padding:8px 14px; border-radius:16px;
}
.mobile-sheet-frame--menu .glass-menu__title--row { font-size:15px; line-height:20px; font-weight:500; }
.mobile-sheet-frame--menu .glass-menu__option:is(:active,:focus-visible,[aria-expanded="true"]) { background:color-mix(in srgb,currentColor 10%,transparent); }
.mobile-sheet-frame--menu .glass-menu__list--popover { padding:0; }
.mobile-sheet-frame--menu .glass-menu__list--popover :is(.glass-menu__description,.glass-menu__option,.glass-menu__title) {
  font-family:var(--glass-anchor-font,inherit);
  color:var(--glass-anchor-ink,var(--mobile-workspace-ink));
}
.mobile-sheet-frame--menu .glass-menu__description {
  display:block;
  margin:4px 0 0;
  padding:0 4px;
  color:var(--mobile-workspace-ink);
  font-size:14px;
  line-height:1.625;
  opacity:.7;
}
.mobile-sheet-frame--menu .glass-menu__option--popover.mobile-action {
  gap:8px; border-radius:20px; padding:8px 20px;
  background-color:color-mix(in srgb,var(--mobile-workspace-ink) 10%,transparent);
  transition:background-color .15s,scale .15s;
}
.mobile-sheet-frame--menu .glass-menu__list--popover > .glass-menu__description + .glass-menu__option--popover { margin-top:12px; }
.mobile-sheet-frame--menu .glass-menu__option--popover.mobile-action:focus-visible { outline:2px solid #3291ff; outline-offset:-2px; }
@media (hover:hover) {
  .mobile-sheet-frame--menu .glass-menu__option--popover.mobile-action:hover:not([disabled]) {
    background-color:color-mix(in srgb,var(--mobile-workspace-ink) 15%,transparent);
  }
}
@media (prefers-reduced-motion:no-preference) {
  .mobile-sheet-frame--menu .glass-menu__option--popover.mobile-action:active:not([disabled]) { scale:.97; }
}
.mobile-sheet-frame--menu .glass-menu__option--popover .glass-menu__title--row { font-size:14px; font-weight:600; }
/* A tinted trigger can open a light lens inside a dark page, or vice versa.
   Read the painted panel tone, not the portal's inherited page colour. */
.mobile-sheet-frame--menu [data-glass-tone="light"]:not([data-glass-off]) .glass-menu__list:not(.glass-menu__list--popover) {
  --mobile-workspace-ink:#171717;
  --mobile-workspace-line:rgb(0 0 0 / .12);
  --glass-danger:#e7000b;
}
.mobile-sheet-frame--menu [data-glass-tone="dark"]:not([data-glass-off]) .glass-menu__list:not(.glass-menu__list--popover) {
  --mobile-workspace-ink:#fff;
  --mobile-workspace-line:rgb(255 255 255 / .14);
  --glass-danger:#ff6467;
}
.mobile-sheet-frame--menu [data-glass-tone] .glass-menu__list:not(.glass-menu__list--popover) .glass-menu__option.mobile-action {
  color:var(--mobile-workspace-ink);
}
/* #endif */
</style>

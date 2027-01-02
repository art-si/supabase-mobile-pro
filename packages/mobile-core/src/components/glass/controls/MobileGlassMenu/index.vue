<script setup lang="ts">
import { computed, inject, ref, watch, onBeforeUnmount } from 'vue'
import type { MobileIconName } from '../../../../assets/icons/icons'
import MobileAction from '../../../actions/MobileAction/index.vue'
import type { GlassGlyph } from '../../../../utils/glass/render/glass-glyphs'
import MobileGlassIcon from '../../actions/MobileGlassIcon/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import MobileBottomSheet from '../../../overlays/MobileBottomSheet/index.vue'
// #ifdef H5
import { createSelectTypeahead } from '../../../../utils/forms/select-typeahead'
import { revealSheetItem, type MenuFocus } from '../../../../composables/overlays/overlay-focus'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif

type MenuItem = { id:string; label:string; icon?:MobileIconName; glyph?:GlassGlyph; group?:string; shortcut?:string; separator?:boolean; disabled?:boolean; destructive?:boolean; checked?:boolean; radio?:boolean; children?:MenuItem[] }
const props = defineProps<{ triggerId:string; label:string; panelTitle?:string; description?:string; mode:'dropdown'|'popover'|'menu'|'sheet'; nativeHosted?:boolean; menuBackdrop?:boolean; over?:'center'; align?:'center'|'end'; side?:'left'|'right'|'top'|'bottom'; menuWidth?:number; compactRows?:boolean; iconOnly?:boolean; tinted?:boolean; customTrigger?:boolean; items?:readonly MenuItem[] }>()
const emit = defineEmits<{ select:[id:string] }>()
const open = defineModel<boolean>({ default:false })
const toolbar = inject('mobile-glass-toolbar',false)
const grouped = computed(() => toolbar && props.compactRows && props.iconOnly && (props.mode==='menu' || props.mode==='dropdown'))
const triggerMaterial = computed<'clear' | 'tinted' | undefined>(() => {
  // #ifdef APP && VUE3-VAPOR
  if (!grouped.value) return props.tinted ? 'tinted' : 'clear'
  // #endif
  return undefined
})
const labelledTrigger = computed(() => !toolbar && props.compactRows && !props.iconOnly &&
  (props.mode === 'dropdown' || (props.mode === 'menu' && props.customTrigger)))
// #ifdef APP && VUE3-VAPOR
import { useSlots } from 'vue'
import { stretchRows } from '../../../../utils/glass/motion/glass-select-motion'
import MobileGlassRim from '../../surfaces/MobileGlassRim/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
const glass = useControlGlass()
const theme = inject(systemInsetsKey,null)
const menuSlots = useSlots()
// #endif
// The glass body anchors the native opening. Keep the inner control's id
// intact for focus, keyboard navigation and the H5 popup's trigger lookup.
const groupAnchor = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (grouped.value) return props.triggerId+'-group'
  // #endif
  return undefined
})
const groupStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (grouped.value && glass.value) return {
    backdropFilter:'blur(12px)',
    backgroundColor:theme?.value['--mobile-glass-track']==='#34353b' ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.6)'
  }
  // #endif
  return undefined
})
const menuFrame = ref<{ reveal:number; out:number; trigger:string }>()
function rowStyle(index:number,depth:number,option?:MenuItem) {
  // #ifdef APP && VUE3-VAPOR
  const frame = menuFrame.value
  const motion = !depth && frame ? stretchRows(frame.reveal,index,frame.out) : undefined
  // Native views cannot use the web menu's [aria-expanded] selector.
  if (!sheetSurface.value && option?.children?.length && !option.disabled && path.value[depth] === option.id) {
    const dark = theme?.value['--mobile-glass-track'] === '#34353b'
    return { ...motion, borderRadius:'16px', backgroundColor:dark ? 'rgba(255,255,255,.1)' : 'rgba(17,31,47,.1)' }
  }
  return motion
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return { '--glass-i':index }
  // #endif
}
const sheetSurface = computed(() => {
  if (props.mode === 'sheet') return true
  // #ifdef APP && VUE3-VAPOR
  // Custom content and long lists need the full scrollable drawer.
  if (menuSlots.default || !props.items?.length || props.items.length > 8 ||
      (props.mode !== 'popover' && props.description) ||
      (props.mode === 'popover' && (props.items.length > 4 || (props.description?.length ?? 0) > 64))) return true
  // #endif
  // #ifdef APP-IOS && VUE3-VAPOR
  return true
  // #endif
  return false
})
const compact = computed(() => props.compactRows && !sheetSurface.value && props.mode !== 'popover')
const anchoredMenu = computed(() => {
  // #ifdef H5
  return props.mode === 'menu' || props.mode === 'dropdown'
  // #endif
  return false
})
function itemRole(row:MenuItem) {
  if (!anchoredMenu.value) return 'button'
  if (row.children?.length) return 'menuitem'
  if (row.radio) return 'menuitemradio'
  return row.checked === undefined ? 'menuitem' : 'menuitemcheckbox'
}
// A sheet may start with a display-mode selector or a return action. Neither
// is in rows, and a conditional slot can be empty even when it is declared.
const leadingHeight = ref(0)
// #ifdef H5
let leadingHost: HTMLElement | undefined
let leadingObserver: ResizeObserver | undefined
function measureLeading(target: unknown) {
  const host = elementOf(target as ElementTarget)
  if (host === leadingHost) return
  leadingObserver?.disconnect()
  leadingHost = host
  if (!host) return
  const measure = () => {
    if (host === leadingHost && host.getClientRects().length) leadingHeight.value = host.offsetHeight
  }
  measure()
  if (typeof ResizeObserver !== 'undefined') {
    leadingObserver = new ResizeObserver(measure)
    leadingObserver.observe(host)
  }
}
onBeforeUnmount(() => leadingObserver?.disconnect())
// #endif
function separated(rows:readonly MenuItem[], index:number) {
  const row = rows[index]
  return row.separator || (index > 0 && (row.group || (row.destructive && !rows[index-1].destructive)))
}
function menuHeight(rows:readonly MenuItem[]) {
  // #ifdef APP && VUE3-VAPOR
  if (sheetSurface.value || rows.length > 8) return undefined
  if (props.mode === 'popover') return 22 + (props.description ? 50 : 0) + rows.length * 50
  return rows.reduce((height,row,index) => height + (compact.value ? 40 : 44) +
    (row.group ? 28 : 0) + (separated(rows,index) ? 9 : 0), 12)
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return undefined
  // #endif
}
const path = ref<string[]>([])
const closing = ref<number>()
const initialItem = ref<string>()
const itemFocus = '.glass-menu__leading [aria-pressed=true], .glass-menu__leading .mobile-action:not([aria-pressed],[aria-disabled=true]), .glass-menu__option[data-menu-start]:not([aria-disabled=true])'
const pointerStart = ref(false)
const pointerBranch = ref<number>()
// #ifdef H5
const menuFocus: MenuFocus = {
  restore: true,
  leave(reason) {
    // An outside press owns its own focus. Tab starts from the root trigger,
    // even when a submenu is open, and must not be undone by the leave animation.
    menuFocus.restore = false
    if (reason === 'tab') document.getElementById(props.triggerId)?.focus({ preventScroll:true })
    open.value = false
  },
}
// H5 view events retain only key and code. Read the native event so IME
// input and browser shortcuts never become menu typeahead.
const triggerRoot = ref<ElementTarget>()
watch(triggerRoot, (root, _, cleanup) => {
  const node = elementOf(root)
  const pointer = (event:PointerEvent) => {
    if (open.value || !anchoredMenu.value) return
    pointerStart.value = event.type === 'pointerdown' && event.button === 0
  }
  node?.addEventListener('pointerdown', pointer, true)
  node?.addEventListener('pointercancel', pointer, true)
  node?.addEventListener('keydown', triggerKey)
  cleanup(() => {
    node?.removeEventListener('pointerdown', pointer, true)
    node?.removeEventListener('pointercancel', pointer, true)
    node?.removeEventListener('keydown', triggerKey)
  })
}, { flush:'post' })

watch(open, (shown, _, cleanup) => {
  if (!shown || typeof document === 'undefined') return
  menuFocus.restore = true
  const keydown = (event: KeyboardEvent) => {
    if (!(event.target instanceof HTMLElement)) return
    const panel = event.target.closest('.mobile-sheet') === event.target
    const list = panel ? event.target.querySelector<HTMLElement>('.glass-menu__list')
      : event.target.closest<HTMLElement>('.glass-menu__list')
    if (!list) return
    const depth = layers.value.findIndex(layer => layer.anchor === list.dataset.menuAnchor)
    if (depth >= 0) {
      pointerBranch.value = undefined
      cancelHover()
      navigate(event, depth, list, panel)
    }
  }
  document.addEventListener('keydown', keydown)
  cleanup(() => document.removeEventListener('keydown', keydown))
}, { immediate:true })
const typing = createSelectTypeahead()
watch([open, path, closing], () => typing.reset())
// #endif
let hoverTimer: ReturnType<typeof setTimeout> | undefined
function cancelHover() { clearTimeout(hoverTimer) }
onBeforeUnmount(cancelHover)
watch(open,shown => {
  cancelHover()
  if (shown) {
    path.value = []
    closing.value = undefined
  } else {
    initialItem.value = undefined
    pointerStart.value = false
    pointerBranch.value = undefined
  }
})
function triggerKey(event:KeyboardEvent) {
  // #ifdef H5
  if (!open.value) pointerStart.value = false
  if (open.value || props.mode === 'popover' || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
    event.altKey || event.ctrlKey || event.metaKey || !['ArrowDown','ArrowUp'].includes(event.key)) return
  // A vertical toolbar owns Up and Down for navigation between its buttons.
  if (document.activeElement?.closest('[role="toolbar"][aria-orientation="vertical"]')) return
  event.preventDefault()
  initialItem.value = event.key === 'ArrowUp' ? props.items?.filter(row => !row.disabled).at(-1)?.id : undefined
  open.value = true
  // #endif
}
// A pointer opens the submenu without highlighting a row. Keyboard
// activation starts at the first enabled item, including after a hover.
function pointBranch(row:MenuItem, depth:number) {
  // #ifdef H5
  if (anchoredMenu.value && row.children?.length && !row.disabled) pointerBranch.value = depth + 1
  // #endif
}
function hoverBranch(event: PointerEvent, row: MenuItem, depth:number) {
  cancelHover()
  if (event.pointerType !== 'mouse' || !row.children?.length) return
  hoverTimer = setTimeout(() => {
    if (!open.value) return
    pointBranch(row,depth)
    choose(row,depth)
  }, 160)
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
  // Dropdown separators arrive between actions. They occupy an animation
  // position without changing the action indices used by keyboard navigation.
  return result.map(layer => {
    let position = 0
    const positions = layer.rows.map((_, index) => {
      if (props.mode === 'dropdown' && separated(layer.rows,index)) position++
      return position++
    })
    return { ...layer, positions }
  })
})
const placement = computed(() => layers.value.map((layer, depth) => ({
  // #ifdef H5
  focus:anchoredMenu.value ? menuFocus : undefined,
  // #endif
  width:depth ? 176 : props.menuWidth ?? (props.mode === 'popover' ? 288 : 176),
  side:props.side, align:props.align, popover:props.mode === 'popover',
  branch:depth > 0, hasBranch:layer.rows.some(row => row.children?.length),
  expanded:depth + 1 < layers.value.length, inset:compact.value ? 6 : 8,
})))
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
// #ifdef H5
function navigate(event:KeyboardEvent, depth:number, list:HTMLElement, panel:boolean) {
  if (!open.value || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
    event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key.length > 1) typing.reset()
  if (panel && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    return
  }
  if (event.key === 'ArrowLeft' && depth) {
    event.preventDefault()
    closeLayer(depth)
    return
  }
  // uni-app wraps event.target in metadata on H5.
  const target = document.activeElement
  if (!(target instanceof HTMLElement)) return
  const buttons = Array.from(list.querySelectorAll<HTMLElement>('.glass-menu__option:not([aria-disabled="true"])'))
  const index = buttons.indexOf(target)
  const rows = layers.value[depth]?.rows.filter(row => !row.disabled)
  if ((!panel && index < 0) || !rows?.length || rows.length !== buttons.length) return
  if (event.key === 'ArrowRight' && rows[index]?.children?.length) {
    event.preventDefault()
    choose(rows[index],depth)
    return
  }
  let next: number
  if (event.key === 'ArrowDown') next = (index + 1) % rows.length
  else if (event.key === 'ArrowUp') next = index <= 0 ? rows.length - 1 : index - 1
  else if (event.key === 'Home' || event.key === 'PageUp') next = 0
  else if (event.key === 'End' || event.key === 'PageDown') next = rows.length - 1
  else if (event.key.length === 1 && event.key !== ' ' && props.mode !== 'popover') {
    next = typing.find(rows.map(row => row.label),index,event.key,Date.now())
  } else return
  if (next < 0) return
  event.preventDefault()
  buttons[next].focus({ preventScroll:true })
  revealSheetItem(buttons[next])
}
// #endif
</script>
<template>
  <view ref="triggerRoot" class="glass-menu" :id="groupAnchor" :role="grouped ? 'group' : undefined" :class="{'glass-menu--grouped':grouped}" :style="groupStyle">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <MobileGlassRim v-if="grouped && glass" action field frost />
    <!-- #endif -->
    <MobileAction v-if="mode !== 'sheet'" :id="triggerId" :data-glass-fill="tinted ? '' : undefined" class="glass-menu__trigger"
      :glass-material="triggerMaterial"
      :class="{ 'glass-menu__trigger--round':iconOnly || (mode === 'menu' && !customTrigger),
        'glass-menu__trigger--compact':!grouped && compactRows && iconOnly && (mode === 'menu' || mode === 'dropdown'),
        'glass-menu__trigger--grouped':grouped, 'glass-menu__trigger--labelled':labelledTrigger,
        'glass-menu__trigger--options':labelledTrigger && mode === 'menu' }"
      :aria-label="label" wrap :aria-expanded="open" :data-mobile-popup="opening" :data-glass-align="align" :data-side="side" :data-menu-width="menuWidth" :data-dropdown="mode === 'dropdown' ? (over || 'below') : undefined"
      :style="menuFrame ? { transform:menuFrame.trigger } : undefined"
      :aria-haspopup="anchoredMenu ? 'menu' : undefined"
      :aria-controls="open ? triggerId + '-panel' : undefined" @click="open = true">
      <slot name="trigger">
      <MobileGlassIcon v-if="mode === 'menu'" name="menu" glyph="Ellipsis" size="16px" />
      <MobileGlassIcon v-if="mode === 'popover'" name="clock" glyph="AlarmClock" size="16px" />
      <!-- #ifdef H5 -->
      <text v-if="opening === 'morph'" class="glass-menu__title" :aria-label="label">
        <text v-for="(letter,index) in Array.from(label)" :key="index" data-glass-char="" aria-hidden="true"
          :style="{ '--glass-c':index }">{{ letter }}</text>
      </text>
      <text v-else-if="mode !== 'menu'" class="glass-menu__title">{{ label }}</text>
      <!-- #endif -->
      <!-- #ifndef H5 -->
      <text v-if="mode !== 'menu'" class="glass-menu__title" :class="{ 'glass-menu__title--clock': mode === 'popover',
        'glass-menu__title--dropdown': mode === 'dropdown', 'glass-menu__title--labelled': labelledTrigger }">{{ label }}</text>
      <!-- #endif -->
      <MobileGlassIcon v-if="mode === 'dropdown'" name="chevron-down" glyph="ChevronDown" size="16px" style="opacity:.6" />
      </slot>
    </MobileAction>
    <MobileBottomSheet v-for="(layer,depth) in layers" :key="layer.anchor" :model-value="open && (closing===undefined || depth < closing)"
      :title="layer.title" :close-label="depth ? '返回上一级' : '关闭' + label"
      compact-title root-portal :anchored="!sheetSurface" material="glass"
      :native-hosted="nativeHosted" :resizable="sheetSurface"
      :menu-backdrop="menuBackdrop && mode === 'sheet' && depth === 0"
      :fit-height="sheetSurface ? 120 + 50 * layer.rows.length + (depth === 0 ? leadingHeight + (description ? 48 : 0) : 0) : undefined"
      :trigger-id="sheetSurface ? undefined : depth ? layer.anchor : groupAnchor ?? layer.anchor" :dialog-id="layer.anchor + '-panel'"
      :initial-focus="(depth ? pointerBranch === depth : pointerStart) ? ':scope' : itemFocus"
      :opening="depth ? 'grow' : opening" :z-index="40+depth"
      :body-height="menuHeight(layer.rows)" :menu-placement="sheetSurface ? undefined : placement[depth]"
      @menu-frame="menuFrame = $event"
      @update:model-value="closeLayer(depth)" @after-leave="afterLeave(depth)">
      <view class="glass-menu__list" :class="{ 'glass-menu__list--sheet':sheetSurface, 'glass-menu__list--popover':mode === 'popover', 'glass-menu__list--compact':compactRows && !sheetSurface }" :data-menu-anchor="layer.anchor">
        <text v-if="depth===0 && description" class="glass-menu__description">{{ description }}</text>
        <!-- #ifdef H5 -->
        <view v-if="depth === 0 && sheetSurface && $slots.default" :ref="measureLeading" class="glass-menu__leading"><slot /></view>
        <slot v-else-if="depth === 0" />
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <slot v-if="depth===0" />
        <!-- #endif -->
        <template v-for="(row,index) in layer.rows" :key="row.id">
        <view v-if="separated(layer.rows,index)" class="glass-menu__separator" role="separator"
          :data-glass-item="mode === 'dropdown' ? '' : undefined"
          :style="mode === 'dropdown' ? rowStyle(layer.positions[index]-1,depth) : undefined" />
        <text v-if="row.group" class="glass-menu__group">{{ row.group }}</text>
        <MobileAction variant="row" class="glass-menu__option" :class="{ 'glass-menu__option--sheet':sheetSurface, 'glass-menu__option--floating':!sheetSurface, 'glass-menu__option--popover': mode === 'popover', 'glass-menu__option--compact': compact, 'glass-menu__option--danger': row.destructive }" block wrap
          :data-menu-start="depth || initialItem === undefined || initialItem === row.id ? '' : undefined"
          :role="itemRole(row)" :tabindex="anchoredMenu || row.disabled ? -1 : 0"
          :aria-haspopup="anchoredMenu && row.children?.length ? 'menu' : undefined"
          :aria-checked="anchoredMenu && !row.children?.length ? (row.radio ? !!row.checked : row.checked) : undefined"
          :id="row.children?.length ? branchId(depth,index) : undefined" :data-glass-branch="row.children?.length ? 'true' : undefined"
          :aria-expanded="row.children?.length ? path[depth]===row.id : undefined" :aria-controls="path[depth]===row.id ? branchId(depth,index)+'-panel' : undefined"
          :data-glass-item="mode === 'popover' ? undefined : ''" :data-glass-pick="mode === 'popover' ? '' : undefined" :style="rowStyle(layer.positions[index],depth,row)"
          @pointerenter="hoverBranch($event,row,depth)" @pointerleave="cancelHover" @pointerdown="pointBranch(row,depth)"
          :disabled="row.disabled" :aria-pressed="anchoredMenu ? undefined : row.checked" @click="choose(row,depth)">
          <MobileGlassIcon v-if="row.icon && row.glyph" :name="row.icon" :glyph="row.glyph" size="16px" :class="{ 'glass-menu__title--danger':row.destructive }" />
          <MobileIcon v-else-if="row.icon" :name="row.icon" :size="sheetSurface ? '20px' : '16px'" :color="row.destructive ? 'var(--glass-danger,#e7000b)' : ''" />
          <text class="glass-menu__title glass-menu__title--row" :class="{ 'glass-menu__title--compact': compact, 'glass-menu__title--danger': row.destructive, 'glass-menu__title--leading': !!row.icon, 'glass-menu__title--trailing': !!row.children?.length || !!row.checked }">{{ row.label }}</text>
          <text v-if="row.shortcut" class="glass-menu__shortcut">{{ row.shortcut }}</text>
          <view v-if="row.radio && row.checked" aria-hidden="true" class="glass-menu__dot" />
          <!-- #ifdef H5 -->
          <svg v-else-if="row.children?.length || row.checked" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"
            :stroke-width="row.checked ? 2.4 : 2" :opacity="row.checked ? 1 : .5">
            <path :d="row.checked ? 'M5 12.5l4.5 4.5L19 7.5' : 'M9 6l6 6-6 6'" />
          </svg>
          <!-- #endif -->
          <!-- #ifndef H5 -->
          <MobileIcon v-else-if="row.children?.length || row.checked" :name="row.checked ? 'check' : 'chevron'" size="18px" />
          <!-- #endif -->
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
/* The reference keeps its 1px border in layout when the lens paints the rim. */
.glass-menu__trigger--labelled.mobile-action { box-sizing:border-box; border:1px solid transparent; }
.glass-menu__trigger--options.mobile-action { padding:0 20px; }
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
/* #ifdef APP-HARMONY && VUE3-VAPOR */
/* The native minimum is the content box. Center short labels and reserve
   the same 8px above and below any labels that wrap. */
.glass-menu__option--sheet.mobile-action { min-height:28px; padding:8px 14px; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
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
/* #ifdef APP && VUE3-VAPOR */
.glass-menu__title--clock { margin-left:8px; font-size:15px; font-weight:500; }
.glass-menu__title--labelled { margin-right:8px; font-size:15px; font-weight:600; }
/* #endif */
.glass-menu__separator { height:1px; margin:4px 14px; background-color:var(--mobile-workspace-line); }
.glass-menu__title--danger { color:var(--glass-danger,#e7000b); }
.glass-menu--grouped {
  position:relative; box-sizing:border-box; flex-shrink:0; align-items:center; justify-content:center;
  width:54px; height:42px; padding:4px; border-radius:999px; border:1px solid transparent;
  background-color:var(--mobile-workspace-surface); box-shadow:0 1px 3px rgba(0,0,0,.1);
}
/* #ifdef APP && VUE3-VAPOR */
.glass-menu__trigger--grouped {
  position:relative; width:44px; min-width:44px; height:32px; min-height:32px;
  padding:0; background-color:transparent; box-shadow:none;
}
.glass-menu__trigger--compact.mobile-action {
  width:40px; min-width:40px; height:40px; min-height:40px; border-radius:20px;
}
.glass-menu__list--compact { padding:6px; }
/* Vapor adds vertical padding outside the minimum row height. */
.glass-menu__option--floating.mobile-action { box-sizing:border-box; padding:0 14px; }
.glass-menu__option--compact.mobile-action { min-height:40px; border-radius:16px; }
.glass-menu__title--compact { font-size:15px; line-height:20px; font-weight:500; }
.glass-menu__group { padding:8px 14px 4px; line-height:16px; font-size:12px; font-weight:500; }
/* #endif */
/* #ifdef H5 */
.glass-menu--grouped {
  border-color:rgb(0 0 0 / 10%); background:rgb(255 255 255 / 60%); backdrop-filter:blur(12px);
}
:global(.mobile-appearance-dark .glass-menu--grouped) {
  border-color:rgb(255 255 255 / 15%); background:rgb(255 255 255 / 10%);
}
.glass-menu__trigger--grouped.mobile-action {
  position:relative; min-height:32px; height:32px; width:44px; padding:0;
  color:var(--plate); background-color:transparent; box-shadow:none;
}
.glass-menu__list--compact { --mobile-glass-menu-row:40px; }
.glass-menu__leading { display:flow-root; }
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
.mobile-sheet-frame--menu .glass-menu__group { padding:8px 14px 4px; line-height:16px; font-size:12px; font-weight:500; color:var(--mobile-workspace-ink); opacity:.55; }
/* The SDK renders the visible shortcut in the row's type and tone. */
.mobile-sheet-frame--menu .glass-menu__shortcut { padding-left:24px; color:var(--mobile-workspace-ink); }
.mobile-sheet-frame--menu .glass-menu__separator { background:color-mix(in srgb,var(--mobile-workspace-ink) 15%,transparent); }
.mobile-sheet-frame--menu .glass-menu__option.mobile-action {
  min-height:var(--mobile-glass-menu-row,40px); padding:8px 14px; border-radius:16px;
}
.mobile-sheet-frame--menu .glass-menu__title--row,
.mobile-sheet-frame--menu .glass-menu__shortcut { font-size:15px; line-height:20px; font-weight:500; }
.mobile-sheet-frame--menu .glass-menu__option:is(:active,:focus-visible,[aria-expanded="true"]):not([aria-disabled="true"]) { background:color-mix(in srgb,currentColor 10%,transparent); }
/* Keyboard focus follows the highlighted row. Keep the outline whenever
   the highlight cannot be painted or the user requests more contrast. */
@supports (background:color-mix(in srgb,currentColor 10%,transparent)) {
  @media not ((prefers-contrast:more) or (forced-colors:active)) {
    .mobile-sheet-frame--menu .glass-menu__option--floating:focus-visible:not(.glass-menu__option--popover,[aria-disabled="true"]) { outline:none; }
  }
}
@media (hover:hover) {
  .mobile-sheet-frame--menu .glass-menu__option:hover:not([aria-disabled="true"],.glass-menu__option--popover) { background:color-mix(in srgb,currentColor 10%,transparent); }
}
.mobile-sheet-frame--menu .glass-menu__list--popover { padding:0 4px 4px; }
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
.mobile-sheet-frame--menu .glass-menu__option--popover.mobile-action:focus-visible { outline:2px solid #3291ff; outline-offset:2px; }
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

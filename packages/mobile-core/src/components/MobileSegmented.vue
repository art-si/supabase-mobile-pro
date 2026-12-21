<script setup lang="ts" generic="Value extends string">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
import { inject } from 'vue'
import { systemInsetsKey } from '../system-insets'
// #endif

import MobileGlassIcon from './MobileGlassIcon.vue'
import type { GlassGlyph } from '../glass-glyphs'
import type { MobileIconName } from '../icons'
import { computed, ref } from 'vue'
import { useControlGlass } from '../display-settings'
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { elementOf, type ElementTarget } from '../form-focus'

defineOptions({ options: { styleIsolation: 'shared' } })

const props = defineProps<{
  label: string
  modelValue: Value
  options: readonly { value: Value; label: string; icon?: MobileIconName; glyph?: GlassGlyph }[]
  disabled?: boolean
  singleRow?: boolean
  fit?: boolean
  vertical?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: Value] }>()
const group = ref<ElementTarget>()
const glass = useControlGlass()
const focused = ref<number>()
const selected = computed(() => Math.max(0, props.options.findIndex(option => option.value === props.modelValue)))

// #ifdef APP && VUE3-VAPOR
const insets = inject(systemInsetsKey, null)
const balanceFive = computed(() => {
  if (props.singleRow || props.options.length !== 5 || !insets) return false
  const styles = insets.value
  const width = parseFloat(styles['--mobile-window-width'])
  const inset = parseFloat(styles['--mobile-workspace-inset'])
  const basis = parseFloat(styles['--mobile-segmented-option-basis'])
  // Subtract the track padding and count the two 2px margins on each option.
  const columns = Math.floor((width - 2 * inset - 4) / (basis + 4))
  return columns === 4
})
// #endif

function select(value: Value) {
  if (!props.disabled && value !== props.modelValue) emit('update:modelValue', value)
}

function tabIndex(index: number) {
  if (props.disabled) return -1
  // #ifdef H5
  return index === (focused.value ?? selected.value) ? 0 : -1
  // #endif
  return 0
}

function leave(event: FocusEvent) {
  // #ifdef H5
  if (!(event.relatedTarget instanceof Node) || !elementOf(group.value)?.contains(event.relatedTarget)) {
    focused.value = undefined
  }
  // #endif
}

function onKeyDown(event: KeyboardEvent, index: number) {
  if (event.isComposing || preventActionKey(event) || props.disabled) return
  // #ifdef H5
  const count = props.options.length
  if (!count) return
  let next: number
  const key = props.vertical ? ({ArrowUp:'ArrowLeft',ArrowDown:'ArrowRight'} as Record<string,string>)[event.key] ?? event.key : event.key
  switch (key) {
    case 'Home': next = 0; break
    case 'End': next = count - 1; break
    case 'ArrowLeft': next = (index - 1 + count) % count; break
    case 'ArrowRight': next = (index + 1) % count; break
    default: return
  }
  event.preventDefault()
  elementOf(group.value)?.querySelectorAll<HTMLElement>('.mobile-segmented__option')[next]?.focus()
  // #endif
}

function onKeyUp(event: KeyboardEvent, value: Value) {
  if (!event.isComposing) activateActionKey(event, () => select(value))
}
</script>

<template>
  <view ref="group" class="mobile-segmented" :class="{ 'mobile-segmented--enabled': !disabled, 'mobile-segmented--single-row': singleRow || vertical, 'mobile-segmented--fit': (fit && singleRow) || vertical, 'mobile-segmented--vertical':vertical }" role="group"
    :aria-label="label" @focusout="leave">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <MobileAction
      v-for="(option, index) in options"
      :key="option.value"
      class="mobile-action mobile-segmented__option"
      :class="{ 'mobile-segmented__option--selected': option.value === modelValue, 'mobile-segmented__option--glass': glass && singleRow && option.value === modelValue, 'mobile-segmented__option--single-row': singleRow, 'mobile-segmented__option--balanced': balanceFive, 'mobile-segmented__option--vertical': vertical }"
      role="button"
      :aria-pressed="option.value === modelValue"
      :disabled="disabled"
      :aria-disabled="disabled || undefined"
      :tabindex="tabIndex(index)"
      hover-class="mobile-action--pressed"
      @focus="focused = index"
      @click="select(option.value)"
      @keydown="onKeyDown($event, index)"
    ><MobileGlassIcon v-if="option.icon" :glyph="option.glyph" :name="option.icon" size="16px" aria-hidden="true" /><text class="mobile-segmented__label" :class="{ 'mobile-segmented__label--selected': option.value === modelValue }">{{ option.label }}</text></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
      v-for="(option, index) in options"
      :key="option.value"
      class="mobile-action mobile-segmented__option"
      :class="{ 'mobile-segmented__option--selected': option.value === modelValue }"
      role="button"
      :aria-pressed="option.value === modelValue"
      :disabled="disabled"
      :aria-disabled="disabled || undefined"
      :tabindex="tabIndex(index)"
      hover-class="mobile-action--pressed"
      @focus="focused = index"
      @click="select(option.value)"
      @keydown="onKeyDown($event, index)"
      @keyup="onKeyUp($event, option.value)"
    ><MobileGlassIcon v-if="option.icon" :glyph="option.glyph" :name="option.icon" size="16px" aria-hidden="true" /><text class="mobile-segmented__label" :class="{ 'mobile-segmented__label--selected': option.value === modelValue }">{{ option.label }}</text></button>
<!-- #endif -->
  </view>
</template>

<style scoped lang="scss">
.mobile-segmented {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 4px;
  /* #endif */
  min-width: 0;
  padding: 4px;
  border-radius: var(--mobile-segmented-radius, 14px);
  font-size: var(--mobile-type-name, max(22rpx, 12px, .875rem));
  background: var(--mobile-segmented-background, var(--tms-surface-muted, var(--smis-surface-muted)));
}

/* #ifndef APP && VUE3-VAPOR */
.mobile-segmented .mobile-segmented__option {
  display: flex;
  align-items: center;
  justify-content: center;
  /* #ifndef APP */
  flex: 1 1 var(--mobile-segmented-option-basis, max(48px, 3.55em));
  /* #endif */
  /* #ifdef APP */
  flex: 1 1 var(--mobile-segmented-option-basis, 50px);
  /* #endif */
  min-width: 0;
  min-height: 44px;
  padding: 4px;
  border-radius: var(--mobile-segmented-radius, 10px);
  color: var(--mobile-segmented-ink, var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary))));
  font-size: var(--mobile-type-name, max(22rpx, 12px, .875rem));
  font-weight: 620;
  line-height: 1.22;
  overflow-wrap: anywhere;
  text-wrap: balance;
  text-align: center;
}

.mobile-segmented .mobile-segmented__option:focus-visible {
  outline: 2px solid var(--tms-primary-strong, var(--smis-primary-strong, #126f64));
  outline-offset: -2px;
}

.mobile-segmented .mobile-segmented__option--selected {
  background: var(--mobile-segmented-selection, var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface))));
  color: var(--mobile-segmented-selection-ink, var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))));
  box-shadow: 0 1px 3px rgb(21 32 51 / 12%);
  font-weight: 720;
}

@media (hover: hover) {
  .mobile-segmented--enabled .mobile-segmented__option:hover {
    color: var(--mobile-segmented-selection-ink, var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))));
  }
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-segmented {
  flex-direction: row;
  width: 100%;
  padding: 2px;
  background-color: var(--mobile-segmented-background, #e6e8ee);
}
.mobile-segmented__option {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: var(--mobile-segmented-option-basis, 50px);
  min-height: var(--mobile-segmented-touch-height, 44px);
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: 0 4px;
  margin: 2px;
  border-radius: var(--mobile-segmented-radius, 10px);
}
.mobile-segmented__option--selected.mobile-action {
  background-color: var(--mobile-directory-active-fill, var(--mobile-segmented-selection, #ffffff));
  box-shadow: 0 1px 3px rgba(21, 32, 51, 0.12);
}
.mobile-segmented__option--glass {
  border-radius: 22px; border-width: 1px; border-style: solid; border-color: rgba(255,255,255,0.45);
  box-shadow: 0 2px 5px rgba(20,25,50,0.13);
}
.mobile-segmented__label { font-size: var(--mobile-type-name, 14px); font-weight: 600; color: var(--mobile-workspace-muted, #566174); }
.mobile-segmented__label--selected { font-weight: 700; color: var(--mobile-workspace-accent, #0f6b5b); }
/* #endif */
.mobile-segmented--single-row { flex-wrap: nowrap; }
/* #ifdef APP && VUE3-VAPOR */
.mobile-segmented__option--single-row { flex: 1 1 48px; min-width: 48px; }
.mobile-segmented__option--balanced { flex-basis: 28%; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-segmented--single-row .mobile-segmented__option { flex-basis: 0px; min-width: 48px; }
/* #endif */
.mobile-segmented--vertical { flex-direction:column; flex-wrap:nowrap; }
/* #ifdef APP && VUE3-VAPOR */
.mobile-segmented__option--vertical { flex:0 0 auto; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-segmented--vertical .mobile-segmented__option { flex:none; }
/* #endif */
/* #ifdef H5 */
.mobile-segmented .mobile-segmented__option { gap:8px; }
.mobile-segmented--vertical .mobile-segmented__option { width:100%; }
/* #endif */
</style>

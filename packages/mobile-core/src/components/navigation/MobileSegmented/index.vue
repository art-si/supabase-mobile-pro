<script setup lang="ts" generic="Value extends string">
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
import { createGlassWidthObserver } from '../../../utils/glass/native/native-glass-width'
// #endif

import MobileGlassIcon from '../../glass/actions/MobileGlassIcon/index.vue'
import type { GlassGlyph } from '../../../utils/glass/render/glass-glyphs'
import type { MobileIconName } from '../../../assets/icons/icons'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fitsTabRow, contentTabRow, contentTabWidths } from '../../../utils/glass/models/glass-tab-model'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import { activateActionKey, preventActionKey, segmentKeyIndex } from '../../../utils/forms/action-keyboard'
import { elementOf, type ElementTarget } from '../../../composables/forms/form-focus'

// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
// #endif
import { useNativeGlassTabs } from '../../../composables/glass/controls/native-glass-tabs'

defineOptions({ options: { styleIsolation: 'shared' } })

const props = defineProps<{
  label: string
  modelValue: Value
  options: readonly { value: Value; label: string; actionLabel?: string; icon?: MobileIconName; glyph?: GlassGlyph }[]
  disabled?: boolean
  singleRow?: boolean
  fit?: boolean
  // #ifdef APP && VUE3-VAPOR
  // Use the kit's intrinsic segments when mirroring a fixed-size GlassTabs.
  nativeFitSize?: 'sm' | 'md' | 'lg'
  // #endif
  contentWidth?: boolean
  vertical?: boolean
  // Explicitly opt untinted business filters into the official hybrid surface.
  surface?: 'hybrid'
  keyboardActivation?: 'automatic' | 'manual' | 'radio'
}>()

const emit = defineEmits<{ 'update:modelValue': [value: Value] }>()
const group = ref<ElementTarget>()
const glass = useControlGlass()
const focused = ref<number>()
const selected = computed(() => Math.max(0, props.options.findIndex(option => option.value === props.modelValue)))

// Dictionary-driven groups can grow or wrap when the locale, text size
// or available space changes. The decision must not depend on the grid
// it activates, otherwise shrinking the window can lock a row in place.
const autoRow = ref(false)
const linear = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (props.contentWidth && !props.singleRow && !props.vertical) return !!contentLayout.value?.single
  // #endif
  return props.singleRow || props.vertical || autoRow.value
})
const selectedOption = computed(() => props.options.some(option => option.value === props.modelValue))
const adaptive = computed(() => glass.value && !props.singleRow && !props.vertical
  && props.options.length >= 2 && props.options.length <= 5 && selectedOption.value)

// #ifdef APP && VUE3-VAPOR
const measuredWidth = ref(0)
const insets = inject(systemInsetsKey, null)
// Keep the native label and the moving lens on the same scale. The Vue
// showcase uses the kit's medium tabs in a stretched, start-aligned row.
const fitMetrics = {
  sm: { height: '28px', padding: '0 12px', size: 12, weight: '500' },
  md: { height: '30px', padding: '0 13px', size: 13, weight: '600' },
  lg: { height: '40px', padding: '0 16px', size: 14, weight: '600' }
} as const
// Native "auto" width can inherit the full parent width. For equal full-width
// labels the kit's max-content size is exact. Keep other labels intrinsic.
const fittedRow = computed(() => {
  if (!props.fit || !props.singleRow || props.vertical || props.contentWidth ||
      props.nativeFitSize !== 'lg' || props.options.length < 2) return
  const chars = props.options[0].label.length
  if (!props.options.every(item => !item.icon && !item.glyph && item.label.length === chars &&
      /^[\u3400-\u9fff]+$/.test(item.label))) return
  const item = chars * fitMetrics.lg.size + 2 * 16
  // A 2px outer rail and a 2px margin around every option.
  const track = (item + 4) * props.options.length + 4
  return { item: item + 'px', track: track + 'px' }
})
const readingSize = computed(() => !props.fit && !props.vertical && insets?.value['--mobile-segmented-label-size'])
const labelSize = computed(() => parseFloat(readingSize.value || insets?.value['--mobile-type-name'] || '') || 14)
const joined = computed(() => tabs.enabled && !props.fit && !props.vertical && !props.contentWidth)
// #ifdef APP-ANDROID || APP-HARMONY
// The H5 rail stays lit as the selection moves, including on fitted
// large filters. Keep smaller and intrinsic-width groups unchanged.
const readingTrack = computed(() => glass.value && tabs.enabled && props.surface === 'hybrid'
  && ((joined.value && !!readingSize.value) || !!fittedRow.value)
  && insets?.value['--mobile-glass-track'] !== '#34353b')
// #endif
// #ifdef APP-HARMONY
const fixedLabels = computed(() => props.singleRow && !props.vertical && props.options.length >= 2
  && props.options.length <= 3 && props.options.every(item => !item.icon))
// #endif
const balanceFive = computed(() => {
  if (linear.value || props.contentWidth || props.options.length !== 5 || !insets) return false
  const styles = insets.value
  const width = parseFloat(styles['--mobile-window-width'])
  const inset = parseFloat(styles['--mobile-workspace-inset'])
  const basis = parseFloat(styles['--mobile-segmented-option-basis'])
  // Subtract the track padding and count the two 2px margins on each option.
  const columns = Math.floor((width - 2 * inset - 4) / (basis + 4))
  return columns === 4
})
const contentLayout = computed(() => {
  if (!props.contentWidth || props.vertical) return
  // A panel may have no native bounds on its first render. Both wrapping and
  // the item bases must use the same estimate until its own width is known.
  const width = measuredWidth.value || (parseFloat(insets?.value['--mobile-window-width'] || '') || 320)
    - 2 * (parseFloat(insets?.value['--mobile-workspace-inset'] || '') || 16)
  const row = contentTabRow(width, labelSize.value, props.options)
  if (row) return { widths:row, single:true }
  // Allow one whole control to wrap, while exceptionally long dictionary
  // labels are still allowed to use two lines inside the full host width.
  return { widths:contentTabWidths(width, labelSize.value, props.options), single:false }
})
function optionLayout(option: (typeof props.options)[number], index: number) {
  const paint = tabs.itemStyle(option.value === props.modelValue, index)
  if (props.nativeFitSize) {
    const { height, padding } = fitMetrics[props.nativeFitSize]
    return { ...paint, flexBasis:fittedRow.value?.item ?? 'auto', flexGrow:0, flexShrink:1, minWidth:props.nativeFitSize === 'md' ? '52px' : '0px',
      minHeight:height, padding }
  }
  if (joined.value) return { ...paint, margin: '0px' }
  const layout = contentLayout.value
  const basis = layout?.widths[index]
  if (!basis) return paint
  if (layout?.single) return { ...paint, minWidth:'48px', flexBasis:basis + 'px', flexShrink:1,
    marginLeft:index === 0 ? '0px' : '2px', marginRight:index === props.options.length - 1 ? '0px' : '2px' }
  return { ...paint, minWidth: basis + 'px', flexBasis: basis + 'px', flexShrink: 0 }
}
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
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  // An explicit interaction policy is independent of the visual treatment.
  // Unspecified consumers retain their existing behavior during migration.
  const radio = props.keyboardActivation === 'radio'
  if (radio && (event.key === 'Home' || event.key === 'End')) return
  const legacyImmediate = props.keyboardActivation === undefined && glass.value && linear.value
  const immediate = radio || props.keyboardActivation === 'automatic' || legacyImmediate
  const key = (radio || legacyImmediate || props.vertical)
    ? ({ ArrowUp: 'ArrowLeft', ArrowDown: 'ArrowRight' } as Record<string, string>)[event.key] ?? event.key
    : event.key
  const host = elementOf(group.value)
  const rtl = radio && host && getComputedStyle(host).direction === 'rtl'
  const direction = rtl && event.key === 'ArrowRight' ? 'ArrowLeft' : rtl && event.key === 'ArrowLeft' ? 'ArrowRight' : key
  const next = segmentKeyIndex(direction, index, props.options.length)
  if (next === undefined) return
  event.preventDefault()
  if (immediate && key.startsWith('Arrow')) select(props.options[next].value)
  host?.querySelectorAll<HTMLElement>('.mobile-segmented__option')[next]?.focus({ preventScroll:true })
  // #endif
}

function onKeyUp(event: KeyboardEvent, value: Value) {
  if (!event.isComposing) activateActionKey(event, () => select(value))
}
const tabs = useNativeGlassTabs(
  () => {
    // #ifdef APP && VUE3-VAPOR
    // Do not bind a lens to estimated positions before the first layout.
    if (props.contentWidth && !props.singleRow && !props.vertical && (!measuredWidth.value || !selectedOption.value)) return false
    // #endif
    return glass.value && !props.disabled && !!linear.value
  },
  () => props.options.findIndex(option => option.value === props.modelValue),
  () => props.options.length, () => !!props.vertical, index => select(props.options[index].value),
  index => {
    const option = props.options[index]
    // #ifdef APP && VUE3-VAPOR
    if (props.nativeFitSize) {
      const { size, weight } = fitMetrics[props.nativeFitSize]
      return { ...option, size, sizeToken:'', weight }
    }
    if (readingSize.value) return {
      ...option, size: labelSize.value, sizeToken: '--mobile-segmented-label-size',
      weight: option.value === props.modelValue ? '600' : '500'
    }
    // #endif
    return { ...option, size: 14, sizeToken: '--mobile-type-name' }
  },
  true, () => props.surface === 'hybrid' && glass.value,
)
// #ifdef H5
const contentColumns = ref('')
// #endif
const trackStyle = computed(() => {
  // #ifdef H5
  if (contentColumns.value) return { ...tabs.trackStyle, gridTemplateColumns: contentColumns.value }
  // #endif
  // #ifdef APP && VUE3-VAPOR
  if (props.nativeFitSize === 'md') {
    if (!tabs.enabled || props.surface === 'hybrid') return tabs.trackStyle
    const dark = insets?.value['--mobile-glass-track'] === '#34353b'
    return { ...tabs.trackStyle, width:'100%', justifyContent:'flex-start',
      backgroundColor:dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.05)' }
  }
  if (props.nativeFitSize) return { ...tabs.trackStyle, alignSelf:'center', width:fittedRow.value?.track ?? 'auto', flexShrink:1 }
  if (contentLayout.value?.single) return { ...tabs.trackStyle, paddingLeft:'0px', paddingRight:'0px' }
  // Equal-width glass choices meet edge to edge. Keep the full 4px
  // gutter on the track so item margins do not shrink the lens.
  if (joined.value) return { ...tabs.trackStyle, padding: '4px', borderRadius: '999px' }
  // #endif
  return tabs.trackStyle
})

// #ifdef H5
let resize: ResizeObserver | undefined
function updateRow() {
  const host = elementOf(group.value)
  if (host && adaptive.value && props.contentWidth) {
    // Use the same intrinsic widths for the touch targets and the travelling
    // highlight as Vapor. A longer label can take room from its neighbours.
    const label = host.querySelector('.mobile-segmented__label') || host
    const row = contentTabRow(host.clientWidth, parseFloat(getComputedStyle(label).fontSize), props.options)
    contentColumns.value = row?.map(width => width + 'px').join(' ') || ''
    autoRow.value = !!row
  } else {
    contentColumns.value = ''
    autoRow.value = !!host && adaptive.value && fitsTabRow(
      host.clientWidth, parseFloat(getComputedStyle(host).fontSize), props.options)
  }
}
function observeRow() {
  resize?.disconnect()
  const host = elementOf(group.value)
  updateRow()
  if (!host || !adaptive.value || typeof ResizeObserver === 'undefined') return
  resize ??= new ResizeObserver(updateRow)
  resize.observe(host)
  const label = props.contentWidth && host.querySelector('.mobile-segmented__label')
  if (label) resize.observe(label)
}
// Listen on the DOM group so shortcuts retain their modifier flags.
// Each action handles its own Space/Enter pair before events bubble here.
function navigate(event: KeyboardEvent) {
  if (!(event.currentTarget instanceof HTMLElement) || !(event.target instanceof HTMLElement)) return
  const items = event.currentTarget.querySelectorAll<HTMLElement>('.mobile-segmented__option')
  const index = Array.from(items).indexOf(event.target)
  if (index >= 0) onKeyDown(event, index)
}
onMounted(() => {
  observeRow()
  elementOf(group.value)?.addEventListener('keydown', navigate)
})
watch([adaptive, () => props.contentWidth, () => props.options], observeRow, { flush: 'post', deep: true })
onBeforeUnmount(() => {
  elementOf(group.value)?.removeEventListener('keydown', navigate)
  resize?.disconnect()
})
// #endif
// #ifdef APP && VUE3-VAPOR
const layout = createGlassWidthObserver(tabs.id ?? '', width => { measuredWidth.value = width })
function updateNativeRow() {
  if (props.contentWidth && !props.vertical) {
    layout.refresh()
    return
  }
  layout.stop()
  measuredWidth.value = 0
  autoRow.value = adaptive.value && fitsTabRow(tabs.width(), labelSize.value, props.options)
}
onMounted(updateNativeRow)
watch([adaptive, () => props.contentWidth, () => props.vertical, () => props.options, () => insets?.value], updateNativeRow, { flush: 'post', deep: true })
onBeforeUnmount(layout.stop)
// #endif
</script>

<template>
  <view ref="group" :id="tabs.id" :style="trackStyle" @touchstart="tabs.down" @touchmove="tabs.move" @touchend="tabs.end" @touchcancel="tabs.cancel" class="mobile-segmented" :data-surface="surface" :class="{ 'mobile-segmented--enabled': !disabled, 'mobile-segmented--single-row': linear, 'mobile-segmented--content': contentWidth && !singleRow && !vertical, 'mobile-segmented--fit': (fit && singleRow) || vertical, 'mobile-segmented--vertical':vertical }" role="group"
    :aria-label="label" @focusout="leave">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <!-- #ifdef APP-ANDROID || APP-HARMONY -->
    <MobileGlassRim v-if="readingTrack" action field frost rail />
    <!-- #endif -->
    <canvas v-if="tabs.enabled" :id="tabs.canvasId" type="2d" class="mobile-tabs__lens" aria-hidden="true" :style="tabs.style" />
    <view v-if="tabs.liveStyle" :style="tabs.liveStyle" aria-hidden="true"><MobileGlassRim traveling :style="tabs.edgeStyle" /></view>
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <!-- #ifdef APP-HARMONY -->
    <!-- Vapor can retain stale styles on recycled loop children during a palette swap. -->
    <template v-if="fixedLabels">
      <view :id="tabs.itemId(0)" :style="optionLayout(options[0], 0)"
        class="mobile-action mobile-segmented__option mobile-segmented__option--single-row"
        :class="{ 'mobile-segmented__option--selected': !tabs.enabled && modelValue === options[0].value }"
        role="button" :aria-pressed="modelValue === options[0].value" :aria-disabled="disabled || undefined" :tabindex="tabIndex(0)"
        :aria-label="options[0].value !== modelValue ? options[0].actionLabel : undefined"
        :hover-class="tabs.enabled || disabled ? 'none' : 'mobile-action--pressed'" @click="tabs.tap(0)"
        @keydown="onKeyDown($event, 0)" @keyup="onKeyUp($event, options[0].value)">
        <text :id="tabs.labelId(0)" :style="tabs.textStyle(modelValue === options[0].value, 0)" class="mobile-segmented__label"
          :class="{ 'mobile-segmented__label--selected': !tabs.enabled && modelValue === options[0].value }">{{ options[0].label }}</text>
      </view>
      <view :id="tabs.itemId(1)" :style="optionLayout(options[1], 1)"
        class="mobile-action mobile-segmented__option mobile-segmented__option--single-row"
        :class="{ 'mobile-segmented__option--selected': !tabs.enabled && modelValue === options[1].value }"
        role="button" :aria-pressed="modelValue === options[1].value" :aria-disabled="disabled || undefined" :tabindex="tabIndex(1)"
        :aria-label="options[1].value !== modelValue ? options[1].actionLabel : undefined"
        :hover-class="tabs.enabled || disabled ? 'none' : 'mobile-action--pressed'" @click="tabs.tap(1)"
        @keydown="onKeyDown($event, 1)" @keyup="onKeyUp($event, options[1].value)">
        <text :id="tabs.labelId(1)" :style="tabs.textStyle(modelValue === options[1].value, 1)" class="mobile-segmented__label"
          :class="{ 'mobile-segmented__label--selected': !tabs.enabled && modelValue === options[1].value }">{{ options[1].label }}</text>
      </view>
      <view v-if="options.length === 3" :id="tabs.itemId(2)" :style="optionLayout(options[2], 2)"
        class="mobile-action mobile-segmented__option mobile-segmented__option--single-row"
        :class="{ 'mobile-segmented__option--selected': !tabs.enabled && modelValue === options[2].value }"
        role="button" :aria-pressed="modelValue === options[2].value" :aria-disabled="disabled || undefined" :tabindex="tabIndex(2)"
        :aria-label="options[2].value !== modelValue ? options[2].actionLabel : undefined"
        :hover-class="tabs.enabled || disabled ? 'none' : 'mobile-action--pressed'" @click="tabs.tap(2)"
        @keydown="onKeyDown($event, 2)" @keyup="onKeyUp($event, options[2].value)">
        <text :id="tabs.labelId(2)" :style="tabs.textStyle(modelValue === options[2].value, 2)" class="mobile-segmented__label"
          :class="{ 'mobile-segmented__label--selected': !tabs.enabled && modelValue === options[2].value }">{{ options[2].label }}</text>
      </view>
    </template>
    <template v-else>
    <!-- #endif -->
    <!-- Keep the measured labels mounted while the glass moves between them. -->
    <view
      v-for="(option, index) in options"
      :key="option.value" :id="tabs.itemId(index)" :style="optionLayout(option, index)"
      class="mobile-action mobile-segmented__option"
      :class="{ 'mobile-segmented__option--selected': option.value === modelValue, 'mobile-segmented__option--single-row': linear, 'mobile-segmented__option--balanced': balanceFive, 'mobile-segmented__option--vertical': vertical }"
      role="button"
      :aria-pressed="option.value === modelValue"
      :aria-label="option.value !== modelValue ? option.actionLabel : undefined"
      :aria-disabled="disabled || undefined"
      :tabindex="tabIndex(index)"
      :hover-class="tabs.enabled || disabled ? 'none' : 'mobile-action--pressed'"
      @focus="focused = index"
      @click="tabs.tap(index)"
      @keydown="onKeyDown($event, index)"
      @keyup="onKeyUp($event, option.value)"
    ><MobileGlassIcon v-if="option.icon" :glyph="option.glyph" :name="option.icon" size="16px" :color="tabs.textStyle(option.value === modelValue,index)?.color" aria-hidden="true" /><text :id="tabs.labelId(index)" :style="tabs.textStyle(option.value === modelValue,index)" class="mobile-segmented__label" :class="{ 'mobile-segmented__label--selected': option.value === modelValue, 'mobile-segmented__label--beside-icon': !!option.icon }">{{ option.label }}</text></view>
    <!-- #ifdef APP-HARMONY -->
    </template>
    <!-- #endif -->
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
      v-for="(option, index) in options"
      :key="option.value"
      class="mobile-action mobile-segmented__option"
      :class="{ 'mobile-segmented__option--selected': option.value === modelValue }"
      role="button"
      :aria-pressed="option.value === modelValue"
      :aria-label="option.value !== modelValue ? option.actionLabel : undefined"
      :disabled="disabled"
      :aria-disabled="disabled || undefined"
      :tabindex="tabIndex(index)"
      hover-class="mobile-action--pressed"
      @focus="focused = index"
      @click="select(option.value)"
      @keydown="preventActionKey"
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
  flex-direction: row;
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

.mobile-segmented__label--beside-icon { margin-left:8px; }
.mobile-segmented__label { font-size: var(--mobile-type-name, 14px); line-height: 1.22; font-weight: 600; color: var(--mobile-workspace-muted, #566174); }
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
/* #ifdef APP && VUE3-VAPOR */
.mobile-tabs__lens { position:absolute; left:-16px; pointer-events:none; }
/* #endif */
</style>

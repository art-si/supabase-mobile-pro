<script setup lang="ts">
import { activateActionKey, preventActionKey } from '../../../../utils/forms/action-keyboard'
import MobileIcon from '../../../base/MobileIcon/index.vue'
// #ifdef APP && VUE3-VAPOR
import { computed, onMounted, ref, watch } from 'vue'
import { useNativeLabelFont, useSystemInsets } from '../../../../composables/layout/system-insets'
// #endif

defineOptions({ options: { styleIsolation: 'apply-shared' } })

const props = defineProps<{
  modelValue: string
  label: string
  reading?: boolean
  nativeGutter?: number
  options: readonly {
    id: string
    name: string
    description: string
    preview: { background: string; surface: string; ink: string; accent: string }
  }[]
}>()

// #ifdef APP && VUE3-VAPOR
const grid = ref<{ getBoundingClientRect?: () => { width: number } }>()
const gridWidth = ref(0)
const insets = useSystemInsets()
const labelFont = useNativeLabelFont()
const scale = computed(() => Number.parseFloat(insets.value['--mobile-type-name'] || '14') / 14)
const viewport = computed(() => Number.parseFloat(insets.value['--mobile-window-width'] || '375'))
const compact = computed(() => props.reading && viewport.value <= 350)
const gutter = computed(() => props.nativeGutter ?? (props.reading && !compact.value ? 12 : 8))
const layout = computed(() => {
  const available = gridWidth.value || (viewport.value
    - Number.parseFloat(insets.value['--mobile-page-inset-left'] || '16')
    - Number.parseFloat(insets.value['--mobile-page-inset-right'] || '16'))
  // The compact 6px inset lets three previews fit a 320px screen.
  // Keep the minimum proportional to text size so larger type can reflow.
  const minimum = (compact.value ? 85 : 92) * scale.value
  const columns = props.reading && viewport.value <= 304 ? 1
    : Math.max(1, Math.min(props.options.length, Math.floor((available + gutter.value) / (minimum + gutter.value))))
  // Leave room for per-card rounding when Harmony remeasures after a theme change.
  const usable = available - (columns - 1) * gutter.value
  const width = columns === 1 ? available : Math.floor((usable - 1) / columns)
  return { columns, width: Math.max(0, width) }
})
function measure() {
  const width = grid.value?.getBoundingClientRect?.().width ?? 0
  if (width > 0) gridWidth.value = width
}
onMounted(measure)
watch(insets, measure, { flush: 'post' })
// #endif

const emit = defineEmits<{ 'update:modelValue': [id: string] }>()

function select(id: string) {
  emit('update:modelValue', id)
}
</script>

<template>
  <view class="theme-picker__options" :class="{ 'theme-picker__options--reading': reading }" role="group" :aria-label="label">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view ref="grid" class="theme-picker__native-grid">
      <view
        v-for="(option, index) in options"
        :key="option.id + ':' + scale"
        class="mobile-action theme-picker__choice"
        :class="{ 'theme-picker__choice--selected': option.id === modelValue }"
        :style="{
          width: layout.width + 'px',
          padding: reading ? ((compact ? 6 : 8) - (option.id === modelValue ? 1 : 0)) + 'px' : undefined,
          borderWidth: reading ? (option.id === modelValue ? '2px' : '1px') : undefined,
          borderColor: reading && option.id !== modelValue ? 'transparent' : undefined,
          marginRight: (index % layout.columns === layout.columns - 1 ? 0 : gutter) + 'px',
          marginTop: (index >= layout.columns ? gutter : 0) + 'px'
        }"
        role="button"
        :tabindex="0"
        :aria-label="option.name"
        :aria-pressed="option.id === modelValue"
        hover-class="mobile-action--pressed"
        @click="select(option.id)"
        @keydown="preventActionKey"
        @keyup="activateActionKey($event, () => select(option.id))"
      >
        <view
          class="theme-preview"
          aria-hidden="true"
          :style="{ backgroundColor: option.preview.background }"
        >
          <view class="theme-preview__heading" :style="{ backgroundColor: option.preview.ink }" />
          <view class="theme-preview__content" :style="{ backgroundColor: option.preview.surface }">
            <view class="theme-preview__line" :style="{ backgroundColor: option.preview.ink }" />
            <view class="theme-preview__line theme-preview__line--short" :style="{ backgroundColor: option.preview.ink }" />
          </view>
          <view class="theme-preview__action" :style="{ backgroundColor: option.preview.accent }" />
        </view>
        <text class="theme-picker__name" :style="labelFont">{{ option.name }}</text>
        <view class="theme-picker__state" :class="{ 'theme-picker__state--selected': option.id === modelValue }">
          <!-- Keep the glyph mounted while Vapor updates the palette. -->
          <view v-show="option.id === modelValue" class="theme-picker__check" aria-hidden="true">
            <MobileIcon name="check" :size="14" tone="accent" />
          </view>
          <text class="theme-picker__description" :class="{ 'theme-picker__description--selected': option.id === modelValue }">{{ option.id === modelValue ? '使用中' : option.description }}</text>
        </view>
      </view>
    </view>
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
<button
      v-for="option in options"
      :key="option.id"
      class="mobile-action theme-picker__choice"
      :class="{ 'theme-picker__choice--selected': option.id === modelValue }"
      role="button"
      :tabindex="0"
      :aria-label="option.name"
      :aria-pressed="option.id === modelValue"
      hover-class="mobile-action--pressed"
      @click="select(option.id)"
      @keydown="preventActionKey"
      @keyup="activateActionKey($event, () => select(option.id))"
    >
      <view
        class="theme-preview"
        aria-hidden="true"
        :style="{
          backgroundColor: option.preview.background,
          '--theme-preview-surface': option.preview.surface,
          '--theme-preview-ink': option.preview.ink,
          '--theme-preview-accent': option.preview.accent
        }"
      >
        <view class="theme-preview__heading" />
        <view class="theme-preview__content"><view class="theme-preview__line" /><view class="theme-preview__line theme-preview__line--short" /></view>
        <view class="theme-preview__action" />
      </view>
      <text class="theme-picker__name">{{ option.name }}</text>
      <view class="theme-picker__state" :class="{ 'theme-picker__state--selected': option.id === modelValue }">
        <view v-if="option.id === modelValue" class="theme-picker__check" aria-hidden="true">
          <MobileIcon name="check" :size="14" tone="accent" />
        </view>
        <text class="theme-picker__description" :class="{ 'theme-picker__description--selected': option.id === modelValue }">{{ option.id === modelValue ? '使用中' : option.description }}</text>
      </view>
    </button>
    <!-- #endif -->
  </view>
</template>

<style scoped lang="scss">
.theme-picker__options--reading {
  --mobile-theme-gap: 12px;
  --mobile-theme-section-gap: 12px;
  --mobile-theme-name-weight: 650;
  --mobile-theme-name-leading: 1.4;
}
/* #ifndef APP && VUE3-VAPOR */
.theme-picker__options--reading .theme-picker__choice--selected.mobile-action {
  background-color: var(--mobile-workspace-accent-surface);
}
@media (max-width: 350px) {
  .theme-picker__options.theme-picker__options--reading {
    --mobile-theme-gap: 8px;
    --mobile-theme-card-padding: 6px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, max(5.3125rem, calc(6 * var(--mobile-type-name, .875rem)))), 1fr));
  }
}
@media (max-width: 304px) {
  .theme-picker__options.theme-picker__options--reading { grid-template-columns: 1fr; }
}
/* #endif */
.theme-picker__options {
  /* #ifndef APP */
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, max(5.75rem, calc(6.5 * var(--mobile-type-name, .875rem)))), 1fr));
  /* #endif */
  /* #ifdef APP */
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  /* #endif */
  /* #ifndef APP */
  gap: var(--mobile-theme-gap, 8px);
  /* #endif */
  min-width: 0;
}

.theme-picker__choice.mobile-action {
  /* #ifdef APP */
  flex: 1 1 92px;
  /* #endif */
  display: flex;
  flex-direction: column;
  align-items: stretch;
  /* #ifndef APP */
  gap: 8px;
  /* #endif */
  min-width: 0;
  min-height: 44px;
  padding: var(--mobile-theme-card-padding, 8px);
  border: 1px solid var(--mobile-workspace-line, var(--tms-line, var(--smis-line, #dce1e8)));
  border-radius: 16px;
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface, #fff)));
  text-align: left;
  white-space: normal;
}

.theme-picker__choice--selected.mobile-action {
  border-color: var(--mobile-workspace-accent, var(--tms-primary-strong, var(--smis-primary-strong, #0f766e)));
  box-shadow: 0 0 0 1px var(--mobile-workspace-accent, var(--tms-primary-strong, var(--smis-primary-strong, #0f766e)));
}

/* #ifndef APP */
.theme-picker__choice.mobile-action:focus-visible {
  outline: 2px solid var(--mobile-workspace-focus, var(--tms-primary-strong, var(--smis-primary-strong, #0f766e)));
  outline-offset: 2px;
}
/* #endif */

.theme-preview {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  /* #ifndef APP */
  gap: 4px;
  /* #endif */
  height: 56px;
  padding: 6px 8px;
  border-radius: 9px;
}

.theme-preview__heading {
  width: 56%;
  height: 5px;
  border-radius: 3px;
  background: var(--theme-preview-ink);
}

.theme-preview__content {
  display: flex;
  flex-direction: column;
  /* #ifndef APP */
  gap: 3px;
  /* #endif */
  padding: 4px 8px;
  border-radius: 5px;
  background: var(--theme-preview-surface);
}

.theme-preview__line {
  height: 3px;
  border-radius: 2px;
  background: var(--theme-preview-ink);
  opacity: .22;
}

.theme-preview__line--short { width: 65%; }

.theme-preview__action {
  width: 45%;
  height: 10px;
  border-radius: 3px;
  background: var(--theme-preview-accent);
}

.theme-picker__name {
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong, #172033)));
  font-size: var(--mobile-type-name, max(14px, .875rem));
  font-weight: var(--mobile-theme-name-weight, 700);
  line-height: var(--mobile-theme-name-leading, 1.35);
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}

.theme-picker__state {
  display: flex;
  align-items: center;
  /* #ifndef APP */
  gap: 4px;
  /* #endif */
  /* #ifndef APP */
  min-height: 1.5em;
  /* #endif */
  /* #ifdef APP */
  min-height: 18px;
  /* #endif */
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #566174)));
  font-size: var(--mobile-type-caption, max(12px, .75rem));
  line-height: 1.5;
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}

.theme-picker__state--selected {
  color: var(--mobile-workspace-accent, var(--tms-primary-strong, var(--smis-primary-strong, #0f766e)));
}

.theme-picker__description {
  font-size: var(--mobile-type-caption, max(12px, .75rem));
  line-height: 1.5;
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #566174)));
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}
.theme-picker__description--selected {
  color: var(--mobile-workspace-accent, var(--tms-primary-strong, var(--smis-primary-strong, #0f766e)));
}

.theme-picker__check {
  /* #ifndef APP */
  display: inline-flex;
  /* #endif */
  /* #ifdef APP */
  display: flex;
  /* #endif */
  flex: none;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
}
/* #ifdef APP && VUE3-VAPOR */
// The measured native grid sets its own gutters. Match the text scale of
// Web/Mini Program with explicit spacing on the actual controls.
.theme-picker__options {
  margin-top: var(--mobile-theme-section-gap, 0px);
  flex-direction: column;
  flex-wrap: nowrap;
}
.theme-picker__native-grid {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: stretch;
  width: 100%;
}
.theme-picker__choice.mobile-action {
  box-sizing: border-box;
  flex: none;
  justify-content: flex-start;
  border-color: var(--mobile-workspace-line, #dce1e8);
  background-color: var(--mobile-workspace-surface, #fff);
}
.theme-picker__choice--selected.mobile-action { border-color: var(--mobile-workspace-accent, #0f766e); }
.theme-preview { flex-shrink: 0; margin-bottom: 8px; }
.theme-preview__heading, .theme-preview__content { flex-shrink: 0; margin-bottom: 4px; }
.theme-preview__line--short { margin-top: 3px; }
.theme-picker__name { font-size: var(--mobile-type-name, 14px); color: var(--mobile-workspace-ink, #172033); }
.theme-picker__state { flex-direction: row; margin-top: 8px; }
.theme-picker__check { margin-right: 4px; }
/* #ifdef APP-HARMONY */
.theme-picker__description { flex: 1; }
/* #endif */
.theme-picker__description { color: var(--mobile-workspace-muted, #566174); }
.theme-picker__description--selected { color: var(--mobile-workspace-accent, #0f766e); }
/* #endif */
</style>

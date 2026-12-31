<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { THEME_PRESETS } from '../../../../stores/appearance/theme-presets'
import { swatchInk, defaults, useDisplaySettings, type AppearancePreset } from '../../../../stores/appearance/display-settings'
import MobileInlineLabel from '../../../forms/MobileInlineLabel/index.vue'
import MobileThemeCards from './MobileThemeCards.vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileAppearanceHeading from '../../MobileAppearanceHeading/index.vue'
import MobileCheckMark from '../../../forms/MobileCheckMark/index.vue'
import MobileThemeColorSheet from '../../MobileThemeColorSheet/index.vue'
import MobileGlassCardLight from '../../../glass/surfaces/MobileGlassCardLight/index.vue'
import MobileGlassIcon from '../../../glass/actions/MobileGlassIcon/index.vue'

defineOptions({ options: { styleIsolation: 'shared' } })
const inlineActions = inject('mobile-inline-actions', false)
const props = defineProps<{ modelValue: string; grouped?: boolean; presets?: AppearancePreset[] }>()
const emit = defineEmits<{ 'update:modelValue': [preset: string]; reset: [] }>()
const display = useDisplaySettings()
const editing = ref(false)
const colors = [
  { name: '珊瑚红', color: '#e54545' }, { name: '暖橙', color: '#dd6b20' },
  { name: '玫红', color: '#c23686' }, { name: '紫罗兰', color: '#9333ea' },
  { name: '草木绿', color: '#198754' }, { name: '石墨灰', color: '#85858d' }
]
const options = computed(() => (props.presets || THEME_PRESETS).map((preset: AppearancePreset) => ({
  ...preset,
  seed: (preset.seed || preset.color).toLowerCase(),
  preview: {
    background: 'var(--mobile-workspace-canvas, var(--tms-bg, var(--smis-bg, #f2f3f6)))',
    surface: 'var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface, #fff)))',
    ink: 'var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong, #172033)))',
    accent: props.presets ? preset.color : 'var(--mobile-theme-' + preset.id + '-accent, ' + preset.color + ')'
  }
})))
const swatches = computed(() => {
  const seed = display?.settings.presetColor.toLowerCase()
  const local = options.value.find(option => option.seed === seed)
  const current = display?.settings.color.toLowerCase() || (!local && seed)
  const presets = options.value.map(option => ({
    key: option.id, id: option.id, name: option.name, fill: option.preview.accent, color: option.color,
    selected: !current && option.id === (local?.id || props.modelValue), custom: false
  }))
  if (!display) return presets
  const extra = colors.map(({ name, color }) => ({ key: color, id: '', name, fill: color, color, selected: current === color, custom: false }))
  if (current && !extra.some(item => item.selected)) {
    extra.push({ key: current, id: '', name: current.toUpperCase(), fill: current, color: current, selected: true, custom: true })
  }
  return [...presets, ...extra]
})
const current = computed(() => swatches.value.find(item => item.selected))

function select(id: string) {
  const option = options.value.find(option => option.id === id)
  if (!option) return
  editing.value = false
  emit('update:modelValue', id)
  // A preset ID may mean a different colour in another product surface.
  display?.update({ color: '', presetColor: option.seed })
}
function applyColor(color: string) {
  display?.update({ color })
}
</script>

<template>
  <view class="theme-picker">
    <template v-if="grouped">
      <MobileAppearanceHeading kind="palette" label="主题色彩">
        <text class="theme-picker__current">{{ current?.name }}</text>
        <MobileAction v-if="display && (display.settings.color || display.settings.style !== defaults.style)"
          variant="icon" :glass-material="inlineActions ? undefined : 'clear'" class="theme-picker__reset" aria-label="恢复预设配色" @click="emit('reset')">
          <MobileGlassIcon name="arrow-counterclockwise" glyph="RotateCcw" size="20px" />
        </MobileAction>
      </MobileAppearanceHeading>
      <view class="theme-picker__palette mobile-group" role="group" aria-label="主题色">
        <MobileGlassCardLight />
        <MobileAction v-for="item in swatches" :key="item.key"
          class="theme-picker__choice mobile-row" :aria-label="item.name" :title="item.name"
          :aria-pressed="item.selected" @click="item.id ? select(item.id) : applyColor(item.color)">
          <view class="theme-picker__ring" :style="{ borderColor: item.selected ? item.fill : 'transparent' }">
            <view class="theme-picker__swatch" :class="{ 'theme-picker__swatch--custom': item.custom }" :style="{ backgroundColor: item.fill }">
              <MobileCheckMark v-if="item.selected" size="21px" :color="swatchInk(item.color)" />
            </view>
          </view>
        </MobileAction>
        <MobileAction v-if="!!display" class="theme-picker__choice mobile-row" aria-label="自定义颜色" aria-haspopup="dialog" :aria-expanded="editing" @click="editing = true">
          <view class="theme-picker__swatch theme-picker__add"><MobileGlassIcon name="add" glyph="Plus" size="20px" /></view>
        </MobileAction>
      </view>
      <MobileThemeColorSheet v-if="!!display" v-model="editing" :color="current?.color || ''" @apply="applyColor" />
    </template>
    <template v-else>
      <view class="theme-picker__label">
        <MobileInlineLabel icon="settings" icon-size="18px" label="主题色" />
      </view>
      <MobileThemeCards :model-value="modelValue" :options="options" label="主题色" @update:model-value="select" />
    </template>
  </view>
</template>

<style scoped lang="scss">
.theme-picker { display: flex; flex-direction: column; min-width: 0; }
.theme-picker__current {
  flex-shrink: 1; font-size: var(--mobile-type-name, 14px);
  /* #ifndef APP */
  max-width: 48%;
  /* #endif */
  /* #ifdef APP */
  width: 48%; text-align: right;
  /* #endif */
  color: var(--mobile-workspace-muted); line-height: 1.4;
}
.theme-picker__reset.mobile-action { margin: 0 0 0 8px; width: 44px; height: 44px; border-radius: 22px; }
.theme-picker__palette {
  display: flex; flex-direction: row; flex-wrap: wrap; padding: 6px 4px;
}
@mixin palette-choice {
  display: flex; flex-direction: row; align-items: center; justify-content: center; box-sizing: border-box;
  width: 16.6666%; min-width: 44px; min-height: 56px; margin: 0; padding: 0;
  border-radius: 24px; background-color: transparent;
}
/* #ifdef APP */
.theme-picker__choice.mobile-row.mobile-action { @include palette-choice; }
/* #endif */
/* #ifndef APP */
.theme-picker__palette .theme-picker__choice.mobile-row.mobile-action { @include palette-choice; }
.theme-picker__palette.mobile-group > .mobile-row + .mobile-row::before { content: none; }
@media (min-width: 640px) {
  .theme-picker__palette .theme-picker__choice.mobile-row.mobile-action { width: auto; flex: 1; }
}
/* #endif */
.theme-picker__ring, .theme-picker__swatch {
  display: flex; align-items: center; justify-content: center; box-sizing: border-box;
  width: 32px; height: 32px; border-radius: 16px;
}
.theme-picker__ring { width: 44px; height: 44px; border-radius: 22px; border: 2.5px solid transparent; }
.theme-picker__swatch--custom { border: 1px solid var(--mobile-workspace-line, #ddd); }
.theme-picker__add { color: var(--mobile-workspace-ink); background-color: var(--mobile-workspace-canvas); }
.theme-picker__label {
  --mobile-inline-pair-gap: 8px;
  display: flex;
  margin-bottom: var(--mobile-space-2, 8px);
  color: var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary)));
  font-size: var(--mobile-theme-label-size, max(14px, .875rem));
  font-weight: 650;
}
</style>

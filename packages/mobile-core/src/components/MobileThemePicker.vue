<script setup lang="ts">
import { computed } from 'vue'
import { THEME_PRESETS } from '../theme-presets'
import type { AppearancePreset } from '../display-settings'
import MobileInlineLabel from './MobileInlineLabel.vue'
import MobileThemeCards from './MobileThemeCards.vue'
import { useDisplaySettings } from '../display-settings'
import MobileAction from './MobileAction.vue'
import MobileGlassCardLight from './MobileGlassCardLight.vue'
import MobileIcon from './MobileIcon.vue'

defineOptions({ options: { styleIsolation: 'shared' } })

const props = defineProps<{ modelValue: string; grouped?: boolean; presets?: AppearancePreset[] }>()
const emit = defineEmits<{ 'update:modelValue': [preset: string] }>()

const display = useDisplaySettings()
const options = computed(() => (props.presets || THEME_PRESETS).map((preset) => ({
  ...preset,
  preview: {
    background: 'var(--mobile-workspace-canvas, var(--tms-bg, var(--smis-bg, #f2f3f6)))',
    surface: 'var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface, #fff)))',
    ink: 'var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong, #172033)))',
    accent: props.presets ? preset.color : 'var(--mobile-theme-' + preset.id + '-accent, ' + preset.color + ')'
  }
})))

function select(id: string) {
  const preset = options.value.find((option) => option.id === id)
  if (preset) {
    if (display?.settings.color) display.update({ color: '' })
    emit('update:modelValue', preset.id)
  }
}
</script>

<template>
  <view class="theme-picker">
    <text v-if="grouped" class="theme-picker__heading">主题色</text>
    <view v-else class="theme-picker__label">
      <MobileInlineLabel icon="settings" icon-size="18px" label="主题色" />
    </view>
    <view v-if="grouped" class="mobile-group" role="group" aria-label="主题色">
      <MobileGlassCardLight />
      <MobileAction v-for="(option, index) in options" :key="option.id"
        class="theme-picker__choice mobile-row mobile-business-account__row" style="min-height:48px;padding-top:0;padding-bottom:0"
        :aria-label="option.name" :aria-pressed="!display?.settings.color && option.id === modelValue" @click="select(option.id)">
        <!-- #ifdef APP && VUE3-VAPOR -->
        <view v-if="index > 0" class="mobile-row__divider" />
        <!-- #endif -->
        <view class="theme-picker__leading"><view class="theme-picker__swatch" :style="{ backgroundColor: option.preview.accent }" /></view>
        <view class="mobile-row__body"><text class="mobile-row__label">{{ option.name }}</text></view>
        <!-- #ifdef APP-HARMONY -->
        <!-- Keep the glyph mounted across palette updates in a recycled Vapor row. -->
        <view aria-hidden="true" :style="{ opacity: !display?.settings.color && option.id === modelValue ? 1 : 0 }">
          <MobileIcon name="check" size="20px" tone="accent" :color="presets ? option.color : ''" />
        </view>
        <!-- #endif -->
        <!-- #ifndef APP-HARMONY -->
        <MobileIcon v-if="!display?.settings.color && option.id === modelValue" name="check" size="20px" tone="accent" aria-hidden="true" />
        <!-- #endif -->
      </MobileAction>
    </view>
    <MobileThemeCards v-else :model-value="modelValue" :options="options" label="主题色" @update:model-value="select" />
  </view>
</template>

<style scoped lang="scss">
.theme-picker { display: flex; flex-direction: column; min-width: 0; }
.theme-picker__leading { display: flex; flex-direction: row; justify-content: center; width: 22px; }
/* #ifdef APP */
.theme-picker { overflow: visible; }
.theme-picker__leading { margin-right: 12px; }
/* #endif */
.theme-picker__swatch { width: 20px; height: 20px; border-radius: 10px; }
.theme-picker__heading { margin-left: 12px; font-size: var(--mobile-type-heading, 15px); font-weight: 600; color: var(--mobile-workspace-muted); }
/* #ifdef APP && VUE3-VAPOR */
.theme-picker__label, .theme-picker__heading { margin-bottom: var(--mobile-space-2, 8px); }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.theme-picker { gap: var(--mobile-space-2, 8px); }
/* #endif */
.theme-picker__label {
  --mobile-inline-pair-gap: 8px;
  display: flex;
  color: var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary)));
  font-size: var(--mobile-theme-label-size, max(14px, .875rem));
  font-weight: 650;
}
</style>

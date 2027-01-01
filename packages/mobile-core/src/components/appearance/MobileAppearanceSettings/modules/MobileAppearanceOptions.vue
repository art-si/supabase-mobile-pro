<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { compactTypeTokens, displayChoices, useDisplaySettings } from '../../../../stores/appearance/display-settings'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileAppearanceChoices from '../../MobileAppearanceChoices/index.vue'
import MobileAppearanceHeading from '../../MobileAppearanceHeading/index.vue'
import MobileGlassCard from '../../../glass/surfaces/MobileGlassCard/index.vue'
import MobileGlassSlider from '../../../glass/controls/MobileGlassSlider/index.vue'
import MobileSelect from '../../../forms/MobileSelect/index.vue'
// #ifdef APP && VUE3-VAPOR
import MobileIcon from '../../../base/MobileIcon/index.vue'
// #endif

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const emit = defineEmits<{ reset: [target: 'scale' | 'display'] }>()
const display = useDisplaySettings()
const glassControls = inject('mobile-glass-controls', false)
const settings = display?.settings
const groups = [
  { key: 'dock', label: '底栏' }, { key: 'motion', label: '选项卡动画' },
  { key: 'glass', label: '液态玻璃' }, { key: 'icons', label: '前缀图标' },
] as const
const rows = groups.map(row => ({
  ...row, choices: displayChoices[row.key].map(id => ({ id, label: id }))
}))
const styles = displayChoices.style.map(id => ({ id, name: id }))
const fonts = displayChoices.font.map(id => ({ id, name: id }))
// Use the workspace's action policy on every target. A forced link on Vapor
// bypasses MobileAction's clear lens, including the press feedback.
const scaleVariant = inject('mobile-inline-actions', false) ? 'link' : undefined
const scale = computed(() => settings?.scale || 100)
const previewScale = ref(scale.value)
// While the slider is held, only the sample follows the draft. Avoid moving
// the slider or changing the workspace's typography under the finger.
const sample = computed(() => settings?.scale || previewScale.value !== scale.value
  ? compactTypeTokens(previewScale.value, true) : undefined)
watch(scale, next => { previewScale.value = next })
</script>

<template>
  <view v-if="settings" class="display-options">
    <MobileSelect label="配色风格" placeholder="配色风格" inline-label anchored pill
      :model-value="settings.style" :options="styles" :clearable="false" @select="display?.update({ style: $event })" />
    <MobileAppearanceChoices v-for="row in rows" :key="row.key" :kind="row.key" :label="row.label"
      :model-value="settings[row.key]" :choices="row.choices" @select="display?.update({ [row.key]: $event })" />
    <MobileAppearanceHeading kind="font" label="字体" />
    <MobileSelect label="字体" placeholder="系统默认" anchored pill
      :model-value="settings.font" :options="fonts" :clearable="false" @select="display?.update({ font: $event })" />
    <MobileAppearanceHeading kind="scale" label="字号" />
    <MobileGlassCard class="display-scale-card" surface="liquid">
      <view class="display-scale">
        <text aria-hidden="true" class="scale-sample" :style="{ fontSize: sample?.['--mobile-type-title'] }">Aa 文字预览</text>
        <text class="scale-value">{{ sample ? previewScale + '%' : '跟随系统' }}</text>
      </view>
      <view class="scale-controls">
        <MobileAction class="scale-action" :variant="scaleVariant" :glass-material="scaleVariant ? undefined : 'clear'" :disabled="scale <= 80" aria-label="减小字号" @click="display?.update({ scale: scale - 5 })">
          <text class="scale-label" :class="{ 'scale-label--disabled': scale <= 80 }">A−</text>
        </MobileAction>
        <view v-if="glassControls" class="scale-track">
          <MobileGlassSlider label="字号百分比" thumb-outline :min="80" :max="140" :step="5" v-model="previewScale" @change="display?.update({ scale: $event })" />
        </view>
        <MobileAction class="scale-action" :variant="scaleVariant" :glass-material="scaleVariant ? undefined : 'clear'" :disabled="scale >= 140" aria-label="增大字号" @click="display?.update({ scale: scale + 5 })">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <text class="scale-label" :class="{ 'scale-label--disabled': scale >= 140 }">A</text>
          <view class="scale-plus">
            <MobileIcon name="add" :tone="scale >= 140 ? 'muted' : 'accent'" size="1.5em" />
          </view>
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <text class="scale-label">A＋</text>
          <!-- #endif -->
        </MobileAction>
      </view>
      <MobileAction v-if="settings.scale" variant="link" block @click="emit('reset', 'scale')">恢复系统字号</MobileAction>
    </MobileGlassCard>
    <MobileAction variant="link" block class="display-reset" @click="emit('reset', 'display')">恢复默认显示选项</MobileAction>
  </view>
</template>

<style scoped>
.display-options { display: flex; flex-direction: column; min-width: 0; margin-top: 8px; overflow: visible; }
.display-scale-card.glass-card { padding: 12px 8px 8px; }
.display-scale, .scale-controls { display: flex; flex-direction: row; align-items: center; justify-content: space-between; }
.display-scale { padding: 0 8px; min-height: 44px; flex-wrap: wrap; }
.scale-sample { font-size: var(--mobile-type-title, 18px); color: var(--mobile-workspace-ink); line-height: 1.3; font-weight: 600; }
.scale-track { flex: 1; min-width: 0; }
.scale-action.mobile-action { display: flex; flex-direction: row; align-items: center; justify-content: center; padding: 0; min-width: 44px; min-height: 44px; border-radius: 22px; }
.scale-label { color: var(--mobile-workspace-accent); font-size: var(--mobile-type-body, 16px); font-weight: 600; }
/* #ifdef APP && VUE3-VAPOR */
.scale-action.mobile-action--disabled { opacity: 1; }
.scale-label--disabled { color: var(--mobile-workspace-muted); }
/* The bundled plus only fills about half its em. Keep one full-width
   character's advance beside A, even at the largest reading size. */
.scale-plus {
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  width: var(--mobile-type-body, 16px); height: var(--mobile-type-body, 16px);
}
/* #endif */
/* #ifdef H5 */
.scale-action.mobile-action[aria-disabled="true"] { --mobile-glass-disabled-opacity:1; opacity:1; }
.scale-action.mobile-action[aria-disabled="true"] .scale-label { color:var(--mobile-workspace-muted); }
/* #endif */
.scale-value { padding: 4px 10px; border-radius: 16px; background-color: var(--mobile-workspace-canvas); font-size: 14px; line-height: 1.4; font-weight: 600; color: var(--mobile-workspace-muted); }
.display-reset { margin: 20px 0; }
</style>

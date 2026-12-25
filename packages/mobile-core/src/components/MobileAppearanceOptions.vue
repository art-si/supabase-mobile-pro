<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import MobileGlassSlider from './MobileGlassSlider.vue'
import MobileGlassCardLight from './MobileGlassCardLight.vue'
import MobileGlassSetting from './MobileGlassSetting.vue'
import { defaults, displayChoices, useDisplaySettings, type DisplayChoice } from '../display-settings'
import MobileAction from './MobileAction.vue'
import MobileField from './MobileField.vue'
import MobileSegmented from './MobileSegmented.vue'
import MobileSelect from './MobileSelect.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const display = useDisplaySettings()
const glassControls = inject('mobile-glass-controls', false)
const settings = display?.settings
const draft = ref(settings?.color || '')
const error = ref('')
const editing = ref(false)
const colors = [
  { name: '珊瑚红', value: '#e54545' }, { name: '暖橙', value: '#dd6b20' },
  { name: '玫红', value: '#c23686' }, { name: '紫罗兰', value: '#9333ea' },
  { name: '草木绿', value: '#198754' }
]
const sections: { key: DisplayChoice; label: string }[] = [
  { key: 'style', label: '配色风格' }, { key: 'black', label: '暗色背景' },
  { key: 'dock', label: '底栏' }, { key: 'motion', label: '选项卡动画' },
  { key: 'glass', label: '液态玻璃' }, { key: 'icons', label: '前缀图标' },
  { key: 'font', label: '字体' },
]
const rows = sections.map(row => ({
  ...row, options: displayChoices[row.key].map(name => ({ value: name, id: name, name, label: name }))
}))
const scale = computed(() => settings?.scale || 100)
const previewScale = ref(scale.value)
watch(scale, next => { previewScale.value = next })
function setChoice(key: DisplayChoice, value: string) {
  display?.update({ [key]: value })
}
function applyColor(value: string) {
  const color = value.trim()
  if (!/^#[0-9a-f]{6}$/i.test(color)) {
    error.value = '请输入六位色值，例如 #D94841'
    return
  }
  error.value = ''
  editing.value = false
  display?.update({ color })
}
function editColor() {
  draft.value = settings?.color || '#D94841'
  error.value = ''
  editing.value = !editing.value
}
</script>

<template>
  <view v-if="settings" class="display-options">
    <view class="display-colors mobile-group" role="group" aria-label="更多主题色">
      <MobileGlassCardLight />
      <MobileAction v-for="color in colors" :key="color.value" class="color-action" :aria-label="color.name"
        :aria-pressed="settings.color === color.value" @click="applyColor(color.value)">
        <view class="color-dot" :class="{ 'color-dot--active': settings.color === color.value }" :style="{ backgroundColor: color.value }" />
      </MobileAction>
      <MobileAction class="color-action" aria-label="自定义颜色" :aria-expanded="editing" @click="editColor">
        <text class="color-add">＋</text>
      </MobileAction>
    </view>
    <view v-if="editing" class="color-editor mobile-group">
      <MobileField v-model="draft" clearable field="appearance-color" label="自定义颜色" placeholder="#D94841" :maxlength="7" :error="error" />
      <MobileAction variant="link" @click="applyColor(draft)">应用颜色</MobileAction>
    </view>
    <text v-if="settings.color" class="display-note">自定义颜色 {{ settings.color }} · 文字会自动调整对比度</text>
    <view v-for="row in rows" :key="row.key" class="display-section">
      <MobileGlassSetting v-if="glassControls && row.key === 'glass'" strength />
      <template v-else>
        <text class="display-title">{{ row.label }}</text>
        <MobileSelect v-if="row.key === 'style' || row.key === 'font'" :label="row.label" :placeholder="row.label" anchored pill
          :model-value="settings[row.key]" :options="row.options" :clearable="false" @select="setChoice(row.key, $event)" />
        <MobileSegmented v-else single-row :label="row.label" :model-value="settings[row.key]" :options="row.options"
          @update:model-value="setChoice(row.key, $event)" />
      </template>
    </view>
    <view class="display-section">
      <text class="display-title">字号</text>
      <view class="mobile-group">
        <MobileGlassCardLight />
        <view class="display-scale">
          <MobileAction class="scale-action" :disabled="scale <= 80" aria-label="减小字号" @click="display?.update({ scale: scale - 5 })"><text class="scale-label">A−</text></MobileAction>
          <text class="scale-value">{{ settings.scale || previewScale !== scale ? previewScale + '%' : '跟随系统' }}</text>
          <MobileAction class="scale-action" :disabled="scale >= 140" aria-label="增大字号" @click="display?.update({ scale: scale + 5 })"><text class="scale-label">A＋</text></MobileAction>
        </view>
        <MobileGlassSlider v-if="glassControls" label="字号百分比" :min="80" :max="140" :step="5" v-model="previewScale" @change="display?.update({scale: $event})" />
        <MobileAction v-if="settings.scale" variant="link" block @click="display?.update({ scale: 0 })">恢复系统字号</MobileAction>
      </view>
    </view>
    <MobileAction variant="link" block class="display-reset" @click="display?.update(defaults)">恢复默认显示选项</MobileAction>
  </view>
</template>

<style scoped>
.display-options, .display-section, .color-editor { display: flex; flex-direction: column; }
/* #ifdef APP && VUE3-VAPOR */
.display-options { margin-top: 8px; overflow: visible; }
.display-section { overflow: visible; }
/* #endif */
.display-section { margin-top: 20px; }
.display-title, .display-note { font-size: var(--mobile-type-heading, 15px); margin: 0 12px 8px; font-weight: 600; color: var(--mobile-workspace-muted); }
.display-note { font-size: var(--mobile-type-label, 13px); margin-top: 8px; }
.display-colors, .display-scale { display: flex; flex-direction: row; align-items: center; flex-wrap: wrap; justify-content: space-around; padding: 5px; }
.color-action.mobile-action, .scale-action.mobile-action { display: flex; align-items: center; justify-content: center; padding: 0; min-width: 44px; min-height: 44px; border-radius: 22px; }
.color-dot { width: 24px; height: 24px; border-radius: 12px; }
.color-dot--active { border-width: 3px; border-style: solid; border-color: var(--mobile-workspace-ink); }
.color-add { color: var(--mobile-workspace-accent); font-size: 24px; }
.color-editor { margin-top: 8px; padding: 16px; }
.scale-label { color: var(--mobile-workspace-accent); font-size: var(--mobile-type-body, 16px); font-weight: 600; }
.scale-value { font-size: var(--mobile-type-body, 16px); color: var(--mobile-workspace-ink); }
.display-reset { margin: 20px 0; }
</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileAction from './components/MobileAction.vue'
import MobileSelect from './components/MobileSelect.vue'
import ReactDemo from './web-glass-react-demo.vue'
import { glassExamples } from './web-glass-examples'

const options = glassExamples.map(item => ({ ...item, group:item.name.split(' · ')[0] }))
const current = ref(glassExamples[0].id)
const index = computed(() => glassExamples.findIndex(item => item.id === current.value))
function step(direction: number) {
  const count = glassExamples.length
  current.value = glassExamples[(index.value + direction + count) % count].id
}
</script>

<template>
  <view class="example-browser">
    <MobileSelect v-model="current" label="React 文档示例" placeholder="选择示例" field="glass-reference"
      :options="options" search-placeholder="搜索组件或示例" :clearable="false" pill />
    <view class="example-browser__controls">
      <MobileAction class="example-browser__step" variant="link" @click="step(-1)">上一个</MobileAction>
      <text aria-live="polite">{{ index + 1 }} / {{ glassExamples.length }}</text>
      <MobileAction class="example-browser__step" variant="link" @click="step(1)">下一个</MobileAction>
    </view>
    <ReactDemo :key="current" :example="current" class="example-browser__scene" />
  </view>
</template>

<style scoped>
.example-browser { margin-top:16px; min-width:0; }
.example-browser__controls {
  display:flex; justify-content:space-between; align-items:center; gap:8px; margin:12px 0; min-height:44px;
  font-size:13px; color:var(--mobile-workspace-muted); font-variant-numeric:tabular-nums;
}
.example-browser__step.mobile-action { min-height:44px; padding:0 16px; border-radius:999px; }
.example-browser__step.mobile-action:active { background: var(--glass-option-highlight, #8882); }
@media (prefers-reduced-motion: no-preference) {
  .example-browser__step.mobile-action { transition: scale 150ms, background-color 150ms; }
  .example-browser__step.mobile-action:active { scale:.97; }
}
.example-browser__scene.paired {
  width:calc(100% + 32px); margin:0 -16px;
  min-height:clamp(340px, 55svh, 560px);
}
</style>

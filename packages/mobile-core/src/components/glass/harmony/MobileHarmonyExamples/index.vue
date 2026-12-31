<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileSelect from '../../../forms/MobileSelect/index.vue'
import ReactDemo from '../../examples/MobileNativeGlassDemo/index.vue'
import { glassExamples } from '../../../../utils/glass/web/examples/web-glass-examples'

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
    <MobileSelect v-model="current" class="example-browser__picker" label="React 文档示例" placeholder="选择示例" field="glass-reference"
      :options="options" search-placeholder="搜索组件或示例" :clearable="false" pill />
    <view class="example-browser__controls">
      <MobileAction class="example-browser__step" variant="link" @click="step(-1)">上一个</MobileAction>
      <text class="caption" aria-live="polite">{{ index + 1 }} / {{ glassExamples.length }}</text>
      <MobileAction class="example-browser__step" variant="link" @click="step(1)">下一个</MobileAction>
    </view>
    <ReactDemo :key="current" :example="current" />
  </view>
</template>

<style scoped>
.example-browser { margin-top:16px; min-width:0; overflow:visible; }
.example-browser__picker { overflow:visible; }
.example-browser__controls {
  flex-direction:row; justify-content:space-between; align-items:center;
  margin:12px 0; min-height:44px;
}
.example-browser__step.mobile-action { min-height:44px; padding:0 16px; border-radius:22px; }
.caption { font-size:13px; color:var(--mobile-workspace-muted); }
</style>

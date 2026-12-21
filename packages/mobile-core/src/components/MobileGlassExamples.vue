<script setup lang="ts">
import { ref } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileGlassGallery from './MobileGlassGallery.vue'
import { changeWithSweep } from '../glass-sweep'

const examples = ref(false)
function toggleExamples() {
  const next = !examples.value
  void changeWithSweep('mobile-glass-showcase', () => { examples.value = next }, next ? 'bottom' : 'top')
}
</script>

<template>
  <view class="mobile-glass-examples">
    <MobileAction id="mobile-glass-showcase" class="mobile-appearance-settings__examples" variant="link" block :aria-expanded="examples" @click="toggleExamples">
      {{ examples ? '收起液态玻璃体验' : '体验液态玻璃组件' }}
    </MobileAction>
    <MobileGlassGallery v-if="examples" />
  </view>
</template>

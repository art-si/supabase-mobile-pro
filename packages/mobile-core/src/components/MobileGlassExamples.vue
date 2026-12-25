<script setup lang="ts">
import { ref } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileGlassGallery from './MobileGlassGallery.vue'
import { useGlassSweep } from '../glass-sweep'

const changeWithSweep = useGlassSweep()
const examples = ref(false)
function toggleExamples() {
  const next = !examples.value
  void changeWithSweep('mobile-glass-showcase', () => { examples.value = next }, next ? 'bottom' : 'top')
}
</script>

<template>
  <view class="mobile-glass-examples">
    <MobileAction id="mobile-glass-showcase" class="mobile-appearance-settings__examples" variant="link" :glass-material="examples ? undefined : 'clear'" block :aria-expanded="examples" @click="toggleExamples">
      {{ examples ? '收起液态玻璃体验' : '体验液态玻璃组件' }}
    </MobileAction>
    <MobileGlassGallery v-if="examples" />
  </view>
</template>

<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.mobile-glass-examples { margin-top:12px; }
/* #endif */
/* #ifdef H5 */
.mobile-glass-examples { display:flex; flex-direction:column; gap:12px; min-width:0; }
.mobile-appearance-settings__examples.mobile-action {
  min-height:48px;
  border-radius:999px;
}
/* #endif */
</style>

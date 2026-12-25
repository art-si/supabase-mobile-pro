<script setup lang="ts">
import { provide } from 'vue'
const props = withDefaults(defineProps<{ label:string; vertical?:boolean; loop?:boolean }>(),{ loop:true })
provide('mobile-glass-toolbar',true)
// #ifdef H5
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { elementOf, type ElementTarget } from '../form-focus'
import { bindGlassToolbar } from '../web-glass-toolbar'
const host = ref<ElementTarget>()
let release:(()=>void) | undefined
onMounted(() => {
  const el = elementOf(host.value)
  if (el) release = bindGlassToolbar(el,() => props.loop !== false)
})
onBeforeUnmount(() => release?.())
// #endif
</script>
<template>
  <view ref="host" class="glass-toolbar" :class="{ 'glass-toolbar--vertical':vertical }" role="toolbar"
    :aria-label="label" :aria-orientation="vertical ? 'vertical' : 'horizontal'">
    <slot />
  </view>
</template>
<style scoped>
.glass-toolbar { display:flex; flex-direction:row; align-items:center; }
/* #ifndef APP */
.glass-toolbar { gap:8px; }
/* #endif */
.glass-toolbar--vertical { flex-direction:column; align-items:stretch; }
</style>

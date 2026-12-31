<script setup lang="ts">
import { provide } from 'vue'
const props = withDefaults(defineProps<{ label:string; vertical?:boolean; loop?:boolean }>(),{ loop:true })
provide('mobile-glass-toolbar',true)
// #ifdef H5
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
import { bindGlassToolbar } from '../../../../utils/glass/web/controls/web-glass-toolbar'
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
  <view ref="host" class="glass-toolbar" :class="{ 'glass-toolbar--vertical':vertical, 'glass-toolbar--inline':!vertical }" role="toolbar"
    :aria-label="label" :aria-orientation="vertical ? 'vertical' : 'horizontal'">
    <slot />
  </view>
</template>
<style scoped>
.glass-toolbar { display:flex; flex-direction:row; align-items:center; }
/* #ifdef APP && VUE3-VAPOR */
/* An inline toolbar follows its groups as their labels expand. Vertical
   map rails retain their host-supplied anchor and stretch behaviour. */
.glass-toolbar--inline { flex-shrink:0; align-self:center; }
/* #endif */
/* #ifndef APP */
.glass-toolbar { gap:8px; }
/* #endif */
.glass-toolbar--vertical { flex-direction:column; align-items:stretch; }
</style>

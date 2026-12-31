<script setup lang="ts">
import { ref, watch } from 'vue'
defineOptions({options:{styleIsolation:'apply-shared'}})
const props=withDefaults(defineProps<{
  src?: string
  name?: string
  size?: number
  decorative?: boolean
  compact?: boolean
  inListRow?: boolean
  initialColor?: string
}>(),{size:44,decorative:true,name:''})
const failed=ref(false)
watch(()=>props.src,()=>{failed.value=false})
</script>
<template>
  <view class="mobile-avatar" :class="{ 'mobile-avatar--compact': compact }" :style="{width:size+'px',height:size+'px'}" :role="decorative?undefined:'img'" :aria-hidden="decorative||undefined" :aria-label="decorative?undefined:(name?name+'的头像':'头像')">
    <image v-if="src&&!failed" :src="src" class="mobile-avatar__image" mode="aspectFill" aria-hidden="true" @error="failed=true" />
    <slot v-else>
      <text class="mobile-avatar__initial" :class="{ 'mobile-avatar__initial--compact': compact, 'mobile-avatar__initial--row': inListRow }" :style="{ color: initialColor }">{{ Array.from(name.trim())[0] }}</text>
    </slot>
  </view>
</template>
<style scoped>
.mobile-avatar{display:flex;align-items:center;justify-content:center;flex:none;overflow:hidden;border-radius:50%;background:var(--mobile-workspace-accent-soft,var(--tms-surface-soft,var(--smis-surface-soft)));color:var(--mobile-workspace-accent,var(--tms-primary,var(--smis-primary)));font-weight:650;font-size: var(--mobile-type-subtitle, 1.125rem)}
.mobile-avatar__image{display:block;width:100%;height:100%}
.mobile-avatar--compact { border-radius: 5px; }
/* #ifdef APP && VUE3-VAPOR */
.mobile-avatar { background-color: var(--mobile-avatar-background, var(--tms-surface-soft, #edf2ee)); }
.mobile-avatar__initial {
  color: var(--mobile-workspace-accent, var(--tms-primary, #0f6b5b));
  font-size: var(--mobile-type-subtitle, 18px);
  font-weight: 650;
}
/* #endif */
/* #ifdef APP-HARMONY && VUE3-VAPOR */
/* Native text does not inherit the grouped list row’s line height. */
.mobile-avatar__initial--row { line-height: 1.4; }
/* #endif */
.mobile-avatar__initial--compact { font-size: var(--mobile-type-action, 15px); }
</style>

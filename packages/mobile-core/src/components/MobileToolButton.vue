<script setup lang="ts">
import { computed } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'
import type { MobileIconName } from '../icons'

defineOptions({ options:{ virtualHost:true,styleIsolation:'apply-shared' } })
const props=withDefaults(defineProps<{
  icon:MobileIconName
  label:string
  caption?:string
  iconOnly?:boolean
  tone?:'accent'|'danger'|'muted'
  disabled?:boolean
  loading?:boolean
  block?:boolean
  pressed?:boolean
  expanded?:boolean
}>(),{pressed:undefined,expanded:undefined})
const emit=defineEmits<{click:[]}>()
const ink=computed(()=>{
  if(props.disabled||props.loading)return 'var(--mobile-workspace-muted)'
  if(props.tone==='danger')return 'var(--tms-red-strong,var(--mobile-action-danger,#b42331))'
  if(props.pressed||props.tone==='accent')return 'var(--mobile-workspace-accent)'
  return props.tone==='muted'?'var(--mobile-workspace-muted)':'var(--mobile-workspace-ink)'
})
</script>

<template>
  <MobileAction variant="plain" class="mobile-tool" :aria-label="label" :aria-pressed="pressed" :aria-expanded="expanded"
    :disabled="disabled" :loading="loading" :block="block" :class="{'mobile-tool--icon':iconOnly,'mobile-tool--disabled':disabled||loading}"
    @click="emit('click')">
    <MobileIcon :name="icon" :size="iconOnly?'19px':'16px'" :color="ink" />
    <text v-if="!iconOnly" class="mobile-tool__text" :style="{color:ink}">{{ caption||label }}</text>
  </MobileAction>
</template>

<style scoped>
.mobile-tool.mobile-action {
  display:flex;flex-direction:row;align-items:center;justify-content:center;
  box-sizing:border-box;min-width:44px;min-height:44px;flex-shrink:1;
  padding:0 var(--mobile-space-2,8px);margin:0;border-radius:var(--mobile-pill-radius,999px);
  color:var(--mobile-workspace-ink);background-color:transparent;
}
.mobile-tool__text {flex-shrink:1;min-width:0;overflow-wrap:anywhere;margin-left:var(--mobile-space-1,4px);font-size:var(--mobile-type-label,13px);font-weight:var(--mobile-font-semibold,600);line-height:1.4;}
.mobile-tool--icon.mobile-action {width:44px;height:44px;padding:0;flex-shrink:0;}
.mobile-tool--disabled.mobile-action {background-color:transparent;color:var(--mobile-workspace-muted);opacity:.58;}
/* #ifdef H5 */
.mobile-tool.mobile-action:focus-visible {outline:2px solid var(--mobile-workspace-accent);outline-offset:-3px;}
.mobile-tool.mobile-action:active:not([aria-disabled="true"]) {background-color:var(--mobile-workspace-accent-surface);}
.mobile-tool.mobile-action[aria-disabled="true"] {background:transparent;}
/* #endif */
</style>

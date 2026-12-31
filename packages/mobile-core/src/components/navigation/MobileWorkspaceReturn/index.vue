<script setup lang="ts">
import { computed } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileInlineLabel from '../../forms/MobileInlineLabel/index.vue'
// #ifdef H5
import { fromWorkspace, returnToWorkspaceFrame, workspaceReturnLocation } from '../../../utils/workspace/workspace-sso'
// #endif

const props = defineProps<{ workspaceOrigin: string; returnUrl?: string }>()
const destination = computed(() => {
  // #ifdef H5
  return fromWorkspace(props.workspaceOrigin) ? workspaceReturnLocation(props.workspaceOrigin, props.returnUrl) : ''
  // #endif
  // #ifndef H5
  return ''
  // #endif
})

function goBack() {
  // #ifdef H5
  if (!destination.value || returnToWorkspaceFrame(props.workspaceOrigin)) return
  window.location.assign(destination.value)
  // #endif
}
</script>

<template>
  <MobileAction v-if="destination" variant="link" class="mobile-action-menu__row workspace-return-row" aria-label="返回工作台" @click="goBack">
    <MobileInlineLabel icon="back" label="返回工作台" icon-size="20px" />
  </MobileAction>
</template>

<style scoped>
.workspace-return-row.mobile-action {
  min-height: var(--mobile-touch-min, 44px);
  color: var(--mobile-workspace-accent);
}
</style>

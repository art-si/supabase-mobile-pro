<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { leaveWorkspace } from '../../../api/auth/workspace-account'
import { isLocalWorkspacePreview } from '../../../utils/workspace/workspace-preview'
import MobileStartup from '../../feedback/MobileStartup/index.vue'

const props = defineProps<{ name: string; mark: string; enter: () => Promise<void> }>()
const emit = defineEmits<{ success: []; localError: [cause: unknown] }>()
const error = ref('')
let active = true
onBeforeUnmount(() => { active = false })

async function open() {
  error.value = ''
  try {
    await props.enter()
    if (active) emit('success')
  } catch (cause) {
    if (!active) return
    if (isLocalWorkspacePreview()) emit('localError', cause)
    error.value = '暂时无法进入' + props.name + '，请重试或返回工作台。'
  }
}
onMounted(open)
</script>

<template>
  <MobileStartup full-mark :name="name" :mark="mark" :message="'正在进入' + name + '…'" :error="error"
    action="重试" secondary-action="返回工作台" loading-action="返回工作台"
    @action="open" @secondary="leaveWorkspace" />
</template>

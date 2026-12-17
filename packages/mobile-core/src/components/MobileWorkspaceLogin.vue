<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { leaveWorkspace } from '../workspace-account'
import MobileStartup from './MobileStartup.vue'

const props = defineProps<{ name: string; mark: string; enter: () => Promise<void> }>()
const emit = defineEmits<{ success: [] }>()
const error = ref('')
let active = true
onBeforeUnmount(() => { active = false })

async function open() {
  error.value = ''
  try {
    await props.enter()
    if (active) emit('success')
  } catch {
    if (active) error.value = '暂时无法进入' + props.name + '，请检查账号是否已开通该应用。'
  }
}
onMounted(open)
</script>

<template>
  <MobileStartup :name="name" :mark="mark" :message="'正在进入' + name + '…'" :error="error"
    action="重试" secondary-action="返回工作台" loading-action="返回工作台"
    @action="open" @secondary="leaveWorkspace" />
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const visible = defineModel<boolean>({ required: true })
const props = defineProps<{ signOut: () => void | Promise<void> }>()
const busy = ref(false)
const failed = ref(false)

watch(visible, (open) => { if (open) failed.value = false })

async function confirm() {
  if (busy.value) return
  busy.value = true
  failed.value = false
  try {
    await props.signOut()
    visible.value = false
  } catch {
    failed.value = true
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <MobileConfirmDialog v-model="visible" title="退出登录" message="退出后需要重新登录才能继续使用。"
    confirm-text="退出登录" busy-text="正在退出…" :busy="busy" keep-open-on-confirm @confirm="confirm">
    <text v-if="failed" class="mobile-sign-out__error" role="alert">没能退出，请重试。</text>
  </MobileConfirmDialog>
</template>

<style scoped lang="scss">
.mobile-sign-out__error {
  color: var(--tms-red-strong, var(--smis-red-strong));
  font-size: .875rem;
  line-height: 1.45;
}
</style>

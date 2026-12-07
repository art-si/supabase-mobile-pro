<script setup lang="ts">
import { ref, watch } from 'vue'
import MobileBottomSheet from './MobileBottomSheet.vue'
// #ifdef APP && VUE3-VAPOR
import MobileAction from './MobileAction.vue'
// #endif
// #ifndef APP && VUE3-VAPOR
import { preventActionKey, activateButtonKey } from '../action-keyboard'
// #endif
import MobileTimeWheel from './MobileTimeWheel.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = defineProps<{ title: string; triggerId: string }>()
const value = defineModel<string>({ default: '' })
const visible = defineModel<boolean>('visible', { required: true })
const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
const selection = ref([8, 0])
const wheelMounted = ref(false)
watch(visible, (open) => {
  if (!open) return
  selection.value = /^([01]\d|2[0-3]):[0-5]\d$/.test(value.value)
    ? value.value.split(':').map(Number) : [8, 0]
  wheelMounted.value = true
}, { immediate: true, flush: 'sync' })
function afterLeave() {
  if (!visible.value) wheelMounted.value = false
}
function confirm() {
  value.value = `${hours[selection.value[0] || 0]}:${minutes[selection.value[1] || 0]}`
  visible.value = false
}
</script>

<template>
  <MobileBottomSheet v-model="visible" :title="props.title" close-label="关闭时间选择"
    root-portal :z-index="180" :trigger-id="triggerId" :dialog-id="`${triggerId}-dialog`"
    @after-leave="afterLeave">
    <view class="mobile-time">
      <MobileTimeWheel v-if="wheelMounted" v-model="selection" />
    </view>
    <template #footer><view class="mobile-time__actions">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <MobileAction class="secondary mobile-time__button mobile-time__button--first" @click="visible = false">取消</MobileAction>
      <MobileAction class="primary mobile-time__button" @click="confirm">确定</MobileAction>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <button class="mobile-action secondary mobile-time__button mobile-time__button--first" hover-class="mobile-action--pressed" @click="visible = false" @keydown="preventActionKey" @keyup="activateButtonKey">取消</button>
      <button class="mobile-action primary mobile-time__button" hover-class="mobile-action--pressed" @click="confirm" @keydown="preventActionKey" @keyup="activateButtonKey">确定</button>
      <!-- #endif -->
    </view></template>
  </MobileBottomSheet>
</template>

<style scoped>
.mobile-time { padding: 0 16px 12px; color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong))); }
.mobile-time__actions { display: flex; flex-direction: row; padding: 12px 0; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-time__actions { gap: 12px; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-time__button--first { margin-right: 12px; }
/* #endif */
.mobile-time__button { flex: 1; min-width: 0; }
</style>

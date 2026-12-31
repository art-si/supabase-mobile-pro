<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileGlassAccordion from '../MobileGlassAccordion/index.vue'

const props = defineProps<{
  title: string
  subtitle?: string
  meta?: string
  icon?: string
  disabled?: boolean
  keepMounted?: boolean
}>()
const expanded = defineModel<boolean>({ default: false })
const accordion = ref<InstanceType<typeof MobileGlassAccordion>>()
const items = computed(() => [{
  id: 'details', content: '', title: props.title, subtitle: props.subtitle,
  meta: props.meta, icon: props.icon, disabled: props.disabled
}])
const selection = computed({
  get: () => expanded.value ? 'details' : '',
  set: (id: string) => { expanded.value = id === 'details' }
})
function revealField(id: string, prefer?: string, scrollBodyId?: string) {
  return accordion.value?.revealField(id, prefer, scrollBodyId)
}
defineExpose({ revealField })
</script>

<template>
  <MobileGlassAccordion ref="accordion" v-model="selection" :items="items" tiles :keep-mounted="keepMounted">
    <template v-if="$slots.heading" #heading><slot name="heading" /></template>
    <template #default><slot /></template>
  </MobileGlassAccordion>
</template>

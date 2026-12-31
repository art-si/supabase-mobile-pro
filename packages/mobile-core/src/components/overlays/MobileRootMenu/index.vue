<script setup lang="ts">
import { computed, watch } from 'vue'
import type { DirectoryApplication } from '../../../api/directory/application-directory'
import type { MobileIconName } from '../../../assets/icons/icons'
import MobileApplicationChooser from '../../directory/MobileApplicationChooser/index.vue'
import MobileGlassMenu from '../../glass/controls/MobileGlassMenu/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const open = defineModel<boolean>({ required: true })
type Action = { id: string; label: string; icon?: MobileIconName; disabled?: boolean; destructive?: boolean }
const props = defineProps<{
  active: string
  triggerId?: string
  onReturn?: () => void
  onAppearance?: () => void
  chooserAppearance?: boolean
  onChoose?: () => void
  actionsOnly?: boolean
  nativeHosted?: boolean
  items?: readonly Action[]
  apps?: DirectoryApplication[]
  loadApps?: () => Promise<DirectoryApplication[]>
  localCodes?: string[]
  emptyTitle?: string
}>()
const emit = defineEmits<{ select: [id: string]; switch: [code: string] }>()
const actions = computed(() => Boolean(props.actionsOnly || props.onReturn))
const chooserItems = computed(() => props.chooserAppearance && props.onAppearance
  ? [...(props.items ?? []), { id: 'appearance', label: '外观设置', icon: 'settings' as const }]
  : props.items)
const options = computed(() => {
  const rows: Action[] = []
  if (props.onReturn) rows.push({ id: 'workspace', label: '返回工作台', icon: 'back' })
  if (props.onAppearance) rows.push({ id: 'appearance', label: '外观设置', icon: 'settings' })
  for (const option of props.items ?? []) {
    if (!rows.some(row => row.id === option.id)) rows.push(option)
  }
  return rows
})
watch(open, value => {
  if (value && !actions.value && props.onChoose) {
    open.value = false
    props.onChoose()
  }
})
function select(id: string) {
  open.value = false
  if (id === 'workspace' && props.onReturn) props.onReturn()
  else if (id === 'appearance' && props.onAppearance) props.onAppearance()
  else emit('select', id)
}
</script>

<template>
  <MobileGlassMenu v-if="actions" v-model="open" mode="sheet" label="工作台操作"
    :trigger-id="triggerId || 'root-menu-' + active" :items="options" :native-hosted="nativeHosted" @select="select" />
  <MobileApplicationChooser v-else-if="!onChoose" v-model="open" :active="active"
    :trigger-id="triggerId || 'root-menu-' + active" :native-hosted="nativeHosted" :apps="apps" :load-apps="loadApps" :local-codes="localCodes"
    :actions="chooserItems" :empty-title="emptyTitle" @action="select" @switch="emit('switch', $event)" />
</template>

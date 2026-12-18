<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import type { DirectoryApplication } from '../application-directory'
import { openBusinessApp, workspaceBackAction } from '../application-navigation'
import type { ThemePresetId } from '../theme'
import MobileAction from './MobileAction.vue'
import MobileApplicationList from './MobileApplicationList.vue'
import MobileBottomSheet from './MobileBottomSheet.vue'
import MobileInlineLabel from './MobileInlineLabel.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const shown = defineModel<boolean>({ required: true })
const props = defineProps<{
  active: string
  apps?: DirectoryApplication[]
  loadApps?: () => Promise<DirectoryApplication[]>
  onReturn?: () => void
  icons?: object
  preset?: ThemePresetId
  localCodes?: string[]
  busy?: boolean
  opening?: string
  error?: string
  selectionError?: string
  placeholderRows?: number
}>()
const emit = defineEmits<{ switch: [code: string]; retry: [] }>()
// The sheet keeps its scroll view mounted after closing. Each visit starts at the return row.
const presentation = ref(0)
const directory = shallowRef<DirectoryApplication[]>([])
const loading = ref(false)
const loadError = ref('')
const openingCode = ref('')
const openError = ref('')
const apps = computed(() => props.apps ?? directory.value)
const opening = computed(() => props.opening || openingCode.value)
const count = computed(() => props.placeholderRows ?? (apps.value.filter(row => row.visible).length || 6))
const back = computed(() => props.onReturn ?? (shown.value ? workspaceBackAction() : undefined))
let revision = 0

async function refresh() {
  if (!props.loadApps) return emit('retry')
  const version = ++revision
  loading.value = true
  loadError.value = ''
  openError.value = ''
  try {
    const entries = await props.loadApps()
    if (version === revision) directory.value = entries
  } catch {
    if (version === revision) loadError.value = '暂时无法获取应用，请重试。'
  } finally {
    if (version === revision) loading.value = false
  }
}
watch(shown, open => {
  revision++
  openError.value = ''
  if (open && props.loadApps) void refresh()
  else if (!open) loading.value = false
}, { immediate: true })

async function select(code: string) {
  if (opening.value || loading.value || props.busy) return
  if (code === props.active) { shown.value = false; return }
  // A supplied directory belongs to the host's router and permission checks.
  if (props.apps) return emit('switch', code)
  const row = directory.value.find(item => item.code === code && item.visible && item.available)
  if (!row) return
  openingCode.value = code
  openError.value = ''
  try {
    await openBusinessApp(row)
    shown.value = false
  } catch {
    openError.value = '暂时无法打开该应用，请稍后重试。'
  } finally { openingCode.value = '' }
}
function goBack() {
  const leave = back.value
  if (!leave || opening.value) return
  shown.value = false
  leave()
}
</script>

<template>
  <MobileBottomSheet v-model="shown" title="选择业务平台" close-label="关闭平台选择"
    :key="presentation" @after-leave="presentation++"
    :busy="!!opening" :tall="count > 5" glass-controls material="glass">
    <view class="application-choices">
      <MobileAction v-if="back" class="application-choices__return" aria-label="返回工作台" :disabled="!!opening" @click="goBack">
        <MobileInlineLabel icon="back" label="返回工作台" icon-size="20px" label-tone="ink" />
      </MobileAction>
      <text v-if="selectionError || openError" class="application-choices__error" role="alert">{{ selectionError || openError }}</text>
      <MobileApplicationList in-sheet :applications="apps" :active="active" :icons="icons" :preset="preset"
        :local-codes="localCodes" :busy="!!busy || loading" :opening="opening" :error="error || loadError"
        :placeholder-rows="count" @select="select" @retry="refresh" />
    </view>
  </MobileBottomSheet>
</template>

<style scoped>
.application-choices {
  display:flex;
  flex-direction:column;
  padding:var(--mobile-space-2, 8px) var(--mobile-space-4, 16px) var(--mobile-space-4, 16px);
}
.application-choices__return.mobile-action {
  box-sizing:border-box;
  width:100%;
  min-height:var(--mobile-touch-min, 44px);
  margin:0 0 var(--mobile-space-2, 8px);
  padding:0 var(--mobile-space-3, 12px);
  justify-content:flex-start;
  border-radius:var(--mobile-control-radius, 12px);
  color:var(--mobile-workspace-ink);
  font-size:var(--mobile-type-action, 15px);
  --mobile-inline-pair-gap:var(--mobile-space-3, 12px);
}
.application-choices__error {
  margin-bottom:var(--mobile-space-2, 8px);
  font-size:var(--mobile-type-label, 13px);
  line-height:1.5;
  color:var(--tms-red-strong);
}
</style>

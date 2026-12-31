<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import type { DirectoryApplication } from '../../../api/directory/application-directory'
// #ifdef APP && VUE3-VAPOR
import { useControlGlass } from '../../../stores/appearance/display-settings'
// #endif
import type { MobileIconName } from '../../../assets/icons/icons'
import { openBusinessApp, workspaceBackAction } from '../../../utils/navigation/application-navigation'
import type { ThemePresetId } from '../../../stores/appearance/theme'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileApplicationList from '../MobileApplicationList/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileInlineLabel from '../../forms/MobileInlineLabel/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const shown = defineModel<boolean>({ required: true })
const props = defineProps<{
  active: string
  triggerId?: string
  nativeHosted?: boolean
  actions?: readonly { id: string; label: string; icon?: MobileIconName; disabled?: boolean }[]
  apps?: DirectoryApplication[]
  loadApps?: () => Promise<DirectoryApplication[]>
  refreshable?: boolean
  onReturn?: () => void
  icons?: object
  preset?: ThemePresetId
  localCodes?: string[]
  busy?: boolean
  opening?: string
  error?: string
  selectionError?: string
  placeholderRows?: number
  emptyTitle?: string
}>()
const emit = defineEmits<{ switch: [code: string]; retry: []; action: [id: string] }>()
// The sheet keeps its scroll view mounted after closing. Each visit starts at the return row.
const presentation = ref(0)
const directory = shallowRef<DirectoryApplication[]>([])
const list = ref<InstanceType<typeof MobileApplicationList>>()
const loading = ref(false)
const loadError = ref('')
const openingCode = ref('')
const openError = ref('')
const apps = computed(() => props.apps ?? directory.value)
const opening = computed(() => props.opening || openingCode.value)
const count = computed(() => props.placeholderRows ?? (apps.value.filter(row => row.visible).length || 6))
const back = computed(() => props.onReturn ?? (shown.value ? workspaceBackAction() : undefined))
// Keep the close button in place when the placeholders become rows. Reserve
// room for the retry action if the request instead returns an error.
const openingRows = ref(0)
// #ifdef APP && VUE3-VAPOR
const controlGlass = useControlGlass()
// #endif
const tall = computed(() => {
  // #ifdef APP-ANDROID && VUE3-VAPOR
  // Keep Android's fitted menu. Harmony uses the H5 opening row count
  // so the title stays still when six placeholders become fewer rows.
  if (controlGlass.value) return false
  // #endif
  return openingRows.value > 5
})
const fitHeight = computed(() => {
  let rows = openingRows.value
  if (!rows || tall.value) return undefined
  const actions = (back.value ? 1 : 0) + (props.actions?.length || 0)
  const loaded = !props.busy && !loading.value
  const error = props.error || loadError.value
  const minimum = error ? 360 : loaded && !apps.value.some(row => row.visible) ? 260 : 0
  // #ifdef APP && VUE3-VAPOR
  // Once permission filtering finishes, fit the real directory, not six placeholders.
  if (loaded && !error && controlGlass.value) rows = apps.value.filter(row => row.visible).length
  // #endif
  return Math.max(112 + rows * 64, minimum) + actions * 52
})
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
  if (open) openingRows.value = count.value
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
    :key="presentation" :trigger-id="triggerId" :native-hosted="nativeHosted" @after-leave="presentation++"
    :busy="!!opening" :tall="tall" :fit-height="fitHeight" glass-controls material="glass" content-insets menu-backdrop hide-footer
    :refreshable="!!loadApps || refreshable" :refreshing="!!busy || loading" @refresh="refresh" @reach-bottom="list?.more()">
    <view class="application-choices">
      <MobileAction v-if="back" class="application-choices__return" variant="link" aria-label="返回工作台" :disabled="!!opening" @click="goBack">
        <MobileInlineLabel icon="back" label="返回工作台" icon-size="20px" label-tone="ink" />
      </MobileAction>
      <text v-if="selectionError || openError" class="application-choices__error" role="alert">{{ selectionError || openError }}</text>
      <MobileApplicationList ref="list" in-sheet :applications="apps" :active="active" :icons="icons" :preset="preset"
        :local-codes="localCodes" :busy="!!busy || loading" :opening="opening" :error="error || loadError"
        :placeholder-rows="count" :empty-title="emptyTitle" @select="select" @retry="refresh" />
      <MobileAction v-for="item in actions" :key="item.id" variant="link" :aria-label="item.label"
        :disabled="!!opening || item.disabled" @click="emit('action', item.id)">
        <MobileInlineLabel v-if="item.icon" :icon="item.icon" :label="item.label" icon-size="18px" />
        <text v-else>{{ item.label }}</text>
      </MobileAction>
    </view>
  </MobileBottomSheet>
</template>

<style scoped>
.application-choices {
  display:flex;
  flex-direction:column;
  padding:var(--mobile-space-2, 8px) var(--mobile-space-4, 16px) var(--mobile-space-4, 16px);
  /* #ifdef APP-HARMONY && VUE3-VAPOR */
  padding-left:var(--sheet-left,16px);
  padding-right:var(--sheet-right,16px);
  /* #endif */
}
.application-choices__return.mobile-action {
  box-sizing:border-box;
  width:100%;
  min-height:var(--mobile-touch-min, 44px);
  margin:0 0 var(--mobile-space-2, 8px);
  padding:0 var(--mobile-space-3, 12px);
  justify-content:flex-start;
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

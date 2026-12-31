<script lang="ts">
// #ifdef H5
import { createLookup } from '../../../api/directory/workspace-lookup'
import { hasWorkspaceLaunch } from '../../../utils/workspace/workspace-sso'
let shared: ReturnType<typeof createLookup> | undefined
let owners = 0
// #endif
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef } from 'vue'
import { workspaceConnection } from '../../../utils/navigation/application-navigation'
import { featureLookup } from '../../../api/directory/lookup-query'
import type { Lookup, LookupSource } from '../../../api/directory/workspace-lookup'
import { openModuleList, openModulePage, leaveModuleList } from '../../../composables/navigation/module-route'
import MobileModuleWorkbench from '../MobileModuleWorkbench/index.vue'
import MobileLookupHome from '../MobileLookupHome/index.vue'
import { brandAsset } from '../../../utils/layout/static-asset'
import { createThemeStore } from '../../../stores/appearance/theme'
const props = defineProps<{ spec: Lookup; view: string; feature?: string }>()
const active = computed(() => featureLookup(props.spec, props.feature))
const theme = createThemeStore('module-' + props.spec.code + '-theme')()
const returnAction = shallowRef<() => void>()
let openWorkspace: (() => void) | undefined
let loadApps: LookupSource['applications']
let reader: { read: (offset: number, term: string) => Promise<{ rows: Record<string, unknown>[]; more: boolean }>; dispose: () => void } | undefined
// #ifdef H5
const { returnUrl } = workspaceConnection()
if (returnUrl && window.parent === window) openWorkspace = () => window.location.assign(returnUrl)
if (hasWorkspaceLaunch() && window.parent !== window) {
  const source = shared ??= createLookup(props.spec)
  owners++
  const handoff = source.whenHosted ?? source.connect?.()
  void handoff?.then(connected => {
    if (connected) returnAction.value = source.leave
  }).catch(() => {})
  const applications = source.applications
  if (applications) loadApps = async () => {
    const entries = await applications()
    returnAction.value = source.leave
    return entries
  }
  reader = {
    read(offset, term) {
      const spec = active.value
      if (!spec) throw new Error('请重新选择功能。')
      return source.read(offset, term, spec)
    },
    dispose: () => {}
  }
  onBeforeUnmount(() => {
    if (--owners === 0) { source.dispose(); shared = undefined }
  })
}
// #endif
</script>

<template>
  <MobileLookupHome v-if="view === 'list' && reader && active" :key="active.list" :spec="active" :reader="reader"
    :back-label="'返回' + spec.title" :on-return="leaveModuleList" />
  <MobileModuleWorkbench v-else :spec="spec" :can-lookup="!!returnAction" :load-apps="loadApps"
    :on-return="returnAction" :on-workspace-login="openWorkspace" :empty-title="!reader ? '登录移动工作台后可查看业务平台' : undefined"
    :theme="theme" :mark="brandAsset('app-mark.png')" :host-classes="['appearance-host', 'appearance-' + theme.preset]"
    @lookup="openModuleList" @open-page="openModulePage" />
</template>

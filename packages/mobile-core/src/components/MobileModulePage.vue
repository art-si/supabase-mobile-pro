<script lang="ts">
// #ifdef H5
import { createLookup } from '../workspace-lookup'
import { hasWorkspaceLaunch } from '../workspace-sso'
let shared: ReturnType<typeof createLookup> | undefined
let owners = 0
// #endif
</script>

<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import type { Lookup, LookupSource } from '../workspace-lookup'
import { openModulePage, returnToModule } from '../module-route'
import MobileModuleWorkbench from './MobileModuleWorkbench.vue'
import MobileLookupHome from './MobileLookupHome.vue'
import { brandAsset } from '../static-asset'
import { createThemeStore } from '../theme'
const props = defineProps<{ spec: Lookup; view: string }>()
const theme = createThemeStore('module-' + props.spec.code + '-theme')()
const home = '/pages/home/index'
let connected = false
let loadApps: LookupSource['applications']
let reader: { read: (offset: number, term: string) => Promise<{ rows: Record<string, unknown>[]; more: boolean }>; dispose: () => void } | undefined
// #ifdef H5
if (hasWorkspaceLaunch() && window.parent !== window) {
  const source = shared ??= createLookup(props.spec)
  owners++
  connected = true
  void source.connect?.().catch(() => {})
  loadApps = source.applications
  reader = { read: source.read, dispose: () => {} }
  onBeforeUnmount(() => {
    if (--owners === 0) { source.dispose(); shared = undefined }
  })
}
// #endif
</script>

<template>
  <MobileLookupHome v-if="view === 'list' && reader" :spec="spec" :reader="reader"
    :back-label="'返回' + spec.title" :on-return="() => returnToModule(home)" />
  <MobileModuleWorkbench v-else :spec="spec" :can-lookup="connected" :load-apps="loadApps"
    :theme="theme" :mark="brandAsset('app-mark.png')" :host-classes="['appearance-host', 'appearance-' + theme.preset]"
    @lookup="openModulePage(home + '?view=list')" @open-page="openModulePage" />
</template>

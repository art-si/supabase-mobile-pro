<script setup lang="ts">
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { openTrackCanvas } from '../../../../utils/glass/native/native-glass-tracks'
import { paintWorkspaceWash } from '../../../../utils/glass/dock/native-workspace-wash'
// #ifdef APP-ANDROID
import { workspaceWashPlan } from '../../../../utils/glass/dock/native-workspace-wash'
import { updateGlassWash } from '../../../../utils/glass/render/glass-bridge'
// #endif

const props = defineProps<{ base?: string; accent: string; dark: boolean; tabbed: boolean; auth: boolean; top: number; width: number; height: number }>()
const owner = getCurrentInstance()!
const id = 'workspace-wash-' + owner.uid
// #ifdef APP-ANDROID
const materialId = id + '-material'
const canvasFallback = ref(false)
// #endif
let disposed = false

let revision=0
let retry:ReturnType<typeof setTimeout>|undefined
function suspend() {
  revision++
  clearTimeout(retry)
}
function release() {
  suspend()
  // #ifdef APP-ANDROID
  try { updateGlassWash(materialId, 0, 0, 0, '') }
  catch { /* The optional plugin may be absent. */ }
  // #endif
}
function bindSurface() {
  suspend()
  const key=revision
  function bind(retryLayout = false) {
    if (disposed || key!==revision) return
    let allowPixels = true
    // #ifdef APP-ANDROID
    // The native view also owns the four lights displayed while its bitmap
    // is being prepared. Reserve a full-window texture for older hosts only.
    allowPixels = false
    const plan = workspaceWashPlan(props)
    let status = -1
    try {
      if (plan) status = updateGlassWash(materialId, plan.width, plan.height, plan.base, plan.layers)
      else updateGlassWash(materialId, 0, 0, 0, '')
    } catch { /* An older plugin may not supply the native wash. */ }
    if (status > 0) {
      canvasFallback.value = false
      return
    }
    if (status === 0 && !retryLayout) return
    if (!canvasFallback.value) {
      canvasFallback.value = true
      void nextTick(() => paint(false))
      return
    }
    // #endif
    paint(allowPixels)
  }
  function paint(allowPixels: boolean) {
    if (disposed || key!==revision) return
    openTrackCanvas(id,owner.proxy,ctx=>{
      if (disposed || key!==revision) return
      // ArkUI truncates the canvas backing width and height to whole vp
      // before applying density. Round the host up, then paint only the
      // exact physical rectangle. Never scale the extra rows into the view.
      const density = ctx.canvas.width / Math.ceil(props.width)
      void paintWorkspaceWash(ctx, props, allowPixels, density, () => !disposed && key === revision)
    })
  }
  void nextTick(bind)
  // Vapor can replace the backing store at the end of the page transition,
  // even when the first binding succeeded with nonzero dimensions.
  retry=setTimeout(() => bind(true),640)
}
onMounted(bindSurface)
onPageHide(release)
// Enabling glass in Settings can mount this component on an already
// covered page. That new instance never received the preceding hide.
onPageShow(bindSurface)
watch(()=>[props.base,props.accent,props.dark,props.tabbed,props.auth,props.top,props.width,props.height],bindSurface,{flush:'post'})
onBeforeUnmount(()=>{ disposed=true; release() })
</script>
<template>
  <!-- #ifdef APP-ANDROID -->
  <view :id="materialId" :flatten="false" class="workspace-wash" :style="{top:top+'px',width:width+'px',height:height+'px'}" aria-hidden="true">
    <canvas v-if="canvasFallback" :id="id" type="2d" class="workspace-wash workspace-wash__fallback" aria-hidden="true" />
  </view>
  <!-- #endif -->
  <!-- #ifndef APP-ANDROID -->
  <canvas :id="id" type="2d" class="workspace-wash" :style="{top:top+'px',width:Math.ceil(width)+'px',height:Math.ceil(height)+'px'}" aria-hidden="true" />
  <!-- #endif -->
</template>
<style scoped>
.workspace-wash { position:absolute; top:0; left:0; pointer-events:none; }
/* #ifdef APP-ANDROID */
.workspace-wash__fallback { width:100%; height:100%; }
/* #endif */
</style>

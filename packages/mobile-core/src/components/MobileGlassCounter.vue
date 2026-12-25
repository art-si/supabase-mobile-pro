<script setup lang="ts">
import { useControlGlass } from '../display-settings'
import { watch } from 'vue'
// #ifdef H5
import { onMounted, ref, watchEffect } from 'vue'
import { glassRenderer } from '../web-glass-provider'
import { elementOf, type ElementTarget } from '../form-focus'
// #endif
const props = defineProps<{ value:string; unit?:string; follow?:boolean }>()
const glass = useControlGlass()
// #ifdef APP && VUE3-VAPOR
import { shallowRef } from 'vue'
import { createNativeReel } from '../glass-counter-model'

const reel = createNativeReel(props.value)
const columns = shallowRef(reel.sample(0))
watch([() => props.value, glass], ([value, enabled], _, cleanup) => {
  let frame: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const now = Date.now()
  reel.update(value, now, enabled)
  function render() {
    columns.value = reel.sample(Date.now())
    if (!reel.moving()) return
    if (typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function')
      frame = requestAnimationFrame(render)
    else timer = setTimeout(render, 16)
  }
  cleanup(() => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    if (timer !== undefined) clearTimeout(timer)
  })
  render()
})
// #endif
// #ifdef H5
const host = ref<ElementTarget>()
onMounted(() => {
  const node = elementOf(host.value)
  if (!node) return
  watchEffect(cleanup => {
    if (!glass.value) return
    let disposed = false
    let release: (() => void) | undefined
    cleanup(() => { disposed = true; release?.() })
    void glassRenderer.counter().then(mount => {
      if (disposed || !node.isConnected) return
      const counter = mount(node)
      const stop = watch(() => props.value, text => counter.update(text, props.follow), { immediate:true })
      release = () => { stop(); counter.remove() }
    }).catch(() => { /* The formatted value remains visible without the optional reel. */ })
  })
})
// #endif
</script>
<template>
  <view class="glass-counter" :aria-label="value + (unit || '')" :aria-live="follow ? 'off' : 'polite'">
    <!-- #ifdef H5 -->
    <view ref="host" aria-hidden="true" class="glass-counter__drums" />
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-for="(column, index) in columns" :key="index" class="glass-counter__column" aria-hidden="true">
      <text v-if="!column.cells.length" class="glass-counter__digit">{{ column.char }}</text>
      <view v-else class="glass-counter__drum">
        <text v-for="cell in column.cells" :key="cell.digit" class="glass-counter__digit glass-counter__cell" :style="cell.style">{{ cell.digit }}</text>
      </view>
    </view>
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <text class="glass-counter__digit" aria-hidden="true">{{ value }}</text>
    <!-- #endif -->
    <text v-if="unit" class="glass-counter__unit" aria-hidden="true">{{ unit }}</text>
  </view>
</template>
<style scoped>
.glass-counter { display:flex; flex-direction:row; justify-content:center; }
/* #ifdef APP && VUE3-VAPOR */
.glass-counter { align-items:flex-end; }
.glass-counter__column { flex-shrink:0; height:52px; }
.glass-counter__drum { position:relative; width:27px; height:52px; overflow:hidden; }
.glass-counter__cell { position:absolute; left:0; top:0; width:100%; text-align:center; }
.glass-counter__unit { line-height:24px; margin-bottom:6px; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-counter { align-items:baseline; }
/* #endif */
.glass-counter__digit,.glass-counter__drums { font-weight:700; color:var(--mobile-workspace-ink); font-size:44px; line-height:52px; }
.glass-counter__unit { color:var(--mobile-workspace-muted); margin-left:6px; font-size:18px; }
/* #ifdef H5 */
.glass-counter__drums:empty,.glass-counter__drums:not(:empty) + .glass-counter__digit { display:none; }
/* #endif */
</style>

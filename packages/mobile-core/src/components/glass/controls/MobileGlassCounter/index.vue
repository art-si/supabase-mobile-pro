<script setup lang="ts">
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { watch } from 'vue'
// #ifdef H5
import { onMounted, ref, watchEffect } from 'vue'
import { glassRenderer } from '../../../../utils/glass/web/render/web-glass-provider'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif
const props = defineProps<{ value:string; unit?:string; follow?:boolean; compact?:boolean; large?:boolean }>()
const glass = useControlGlass()
// #ifdef APP && VUE3-VAPOR
import { shallowRef } from 'vue'
import { createNativeReel } from '../../../../utils/glass/models/glass-counter-model'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'

// Match the em used by the RangeSlider label and Tabs distance in the docs.
const compact = !!(props.follow || props.compact)
const reel = createNativeReel(props.value, compact ? 13 : props.large ? 60 : 44)
const columns = shallowRef(reel.sample(0))
watch([() => props.value, glass], ([value, enabled], _, cleanup) => {
  let frame: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const now = Date.now()
  const animate = enabled && bindGlass('', '', false) !== 0
  reel.update(value, now, animate, props.follow)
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
    <view ref="host" aria-hidden="true" class="glass-counter__drums" :class="{ 'glass-counter__digit--large': large }" />
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-for="(column, index) in columns" :key="index" class="glass-counter__column" :class="{ 'glass-counter__column--small': compact, 'glass-counter__column--large': large }" aria-hidden="true">
      <text v-if="!column.cells.length" class="glass-counter__digit" :class="{ 'glass-counter__digit--small': compact, 'glass-counter__digit--large': large }">{{ column.char }}</text>
      <view v-else class="glass-counter__drum" :class="{ 'glass-counter__drum--small': compact, 'glass-counter__drum--large': large }">
        <text v-for="cell in column.cells" :key="cell.digit" class="glass-counter__digit glass-counter__cell" :class="{ 'glass-counter__digit--small': compact, 'glass-counter__digit--large': large }" :style="cell.style">{{ cell.digit }}</text>
      </view>
    </view>
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <text class="glass-counter__digit" :class="{ 'glass-counter__digit--large': large }" aria-hidden="true">{{ value }}</text>
    <!-- #endif -->
    <text v-if="unit" class="glass-counter__unit" :class="{ 'glass-counter__unit--large': large }" aria-hidden="true">{{ unit }}</text>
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
.glass-counter__digit--large { font-size:60px; line-height:60px; font-weight:600; }
.glass-counter__unit--large { font-size:24px; font-weight:500; }
/* #ifdef APP && VUE3-VAPOR */
.glass-counter__column--large { height:60px; }
.glass-counter__drum--large { height:60px; width:35px; }
.glass-counter__unit--large { line-height:32px; margin-bottom:4px; }
.glass-counter__column--small { height:19.5px; }
.glass-counter__drum--small { height:19.5px; width:8px; }
.glass-counter__digit--small { font-size:13px; line-height:19.5px; font-weight:500; color:var(--mobile-workspace-muted); }
/* #endif */
/* #ifdef H5 */
.glass-counter__drums:empty,.glass-counter__drums:not(:empty) + .glass-counter__digit { display:none; }
/* #endif */
</style>

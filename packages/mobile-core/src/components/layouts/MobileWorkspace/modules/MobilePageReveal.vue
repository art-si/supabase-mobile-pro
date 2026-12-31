<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { onPageHide, onPageShow, onResize } from '@dcloudio/uni-app'
import { pageMotion } from '../../../../utils/glass/motion/glass-page-motion'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { bezierEase } from '../../../../utils/glass/native/native-glass-wave'

const props = defineProps<{ feed?: boolean }>()
const glass = useControlGlass()
const waveEase = bezierEase(...pageMotion.waveEase)
const ease = bezierEase(...pageMotion.ease)
const { wave, body, feed: feedTiming } = pageMotion
const frame = shallowRef<{ veil:number; width:number; opacity:number; transform:string }>()
let returning = false
let timer:ReturnType<typeof setTimeout> | undefined
function stop() {
  clearTimeout(timer)
  frame.value = undefined
}
// Sample H5 keyframes by elapsed time. Never capture the page or delay navigation.
function reveal(direction:number) {
  stop()
  if (!glass.value) return
  const width = uni.getWindowInfo().windowWidth * wave.width
  const start = Date.now()
  const fade = props.feed
  const duration = fade ? feedTiming.ms : wave.ms
  const from = direction > 0 ? wave.from : wave.to
  const to = direction > 0 ? wave.to : wave.from
  function draw() {
    const t = Math.max(0,Date.now()-start)
    if (t >= duration) return stop()
    const p = waveEase(t/wave.ms)
    const first = p < wave.wide
    const q = first ? p / wave.wide : (p-wave.wide)/(1-wave.wide)
    const x = first ? from+(wave.middle-from)*q : wave.middle+(to-wave.middle)*q
    const scale = first ? .45+.85*q : 1.3-.75*q
    const opacity = wave.opacity*(p < wave.peak ? p/wave.peak : (1-p)/(1-wave.peak))
    const veil = fade ? (1-feedTiming.opacity)*(1-ease(t/feedTiming.ms))
      : (1-body.opacity)*Math.max(0,1-ease(t/body.ms)/body.settle)
    frame.value = { veil, width, opacity, transform:'translateX('+x*width+'px) scaleX('+scale+')' }
    timer = setTimeout(draw,16)
  }
  draw()
}
onMounted(()=>{ if (!props.feed && getCurrentPages().length>1) reveal(1) })
onPageHide(()=>{ returning = true; stop() })
onPageShow(()=>{ if (returning) reveal(-1); returning = false })
onResize(stop)
watch(glass, stop)
onBeforeUnmount(stop)
</script>

<template>
  <view v-if="frame" class="reveal" aria-hidden="true">
    <view v-if="frame.veil > 0" class="reveal__veil" :style="{opacity:frame.veil}" />
    <view v-if="!feed" class="reveal__strip" :style="{width:frame.width+'px',opacity:frame.opacity,transform:frame.transform,backdropFilter:'blur(3px)'}" />
  </view>
</template>

<style scoped>
.reveal { position:fixed; top:0; bottom:0; left:0; right:0; z-index:12; overflow:hidden; pointer-events:none; }
.reveal__veil { position:absolute; top:0; bottom:0; left:0; right:0; background-color:var(--mobile-workspace-canvas); pointer-events:none; }
.reveal__strip {
  position:absolute; left:0; top:-5%; height:110%; border-radius:999px; pointer-events:none;
  background-image:linear-gradient(to right,rgba(255,255,255,0),rgba(17,113,99,.1),rgba(255,255,255,.15),rgba(255,255,255,0));
}
</style>

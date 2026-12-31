<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onMounted, ref, watch } from 'vue'
import { beginTrack, openTrackCanvas } from '../../../../../utils/glass/native/native-glass-tracks'
import { createFrameScheduler } from '../../../../../utils/layout/frame-scheduler'
import { carouselEdge, carouselPage, paintCarouselEdge, type CarouselFrame } from '../../../../../utils/platform/native/interaction/native-carousel-edge'

const props = defineProps<{
  geometry:CarouselFrame; visible:boolean; index:number; vertical:boolean
  host?:string; panel:string; moving:boolean; drag?:number
  paper:string; palettes:readonly string[][]; seeds:readonly number[][]
}>()
const owner = getCurrentInstance()!
const prefix = 'carousel-edge-' + owner.uid + '-'
const mounted = ref(false)
const ready = ref(false)
const strips = computed(() => [false,true].flatMap(end => {
  const box = carouselEdge(props.geometry,props.vertical,end)
  if (!box) return []
  return [{ box, id:prefix+(end ? 'end' : 'start'), style:{
    width:box.width+'px', height:box.height+'px', top:box.top+'px', left:box.left+'px',
  }}]
}))
onMounted(() => { mounted.value = true })
type Rect = {left:number;top:number;width:number;height:number}
function slidePosition() {
  if (!props.moving) return props.index
  if (props.drag !== undefined) return props.drag
  // Read only layout bounds, including the snap after the finger lifts.
  const api = uni as unknown as {getElementById?:(id:string)=>{getBoundingClientRect:()=>Rect}|null}
  try {
    const host = props.host && api.getElementById?.(props.host)?.getBoundingClientRect()
    const face = api.getElementById?.(props.panel+props.index)?.getBoundingClientRect()
    if (host && face) return carouselPage(props.geometry,props.vertical,props.index,host,face)
  } catch { /* A recycled swiper item can be absent during a jump. */ }
}
watch([mounted,strips,()=>props.visible],(_,__,cleanup) => {
  ready.value = false
  if (!mounted.value || !props.visible || !strips.value.length) return
  let stale = false
  const canvases = new Map<string,CanvasRenderingContext2D>()
  let previous:number | undefined
  const frame = createFrameScheduler(() => {
    if (stale || canvases.size !== strips.value.length) return
    const page = slidePosition()
    if (props.moving && props.drag === undefined) frame.schedule()
    if (page === undefined) { ready.value = false; return }
    if (ready.value && previous !== undefined && Math.abs(previous-page)*props.geometry.stride < .5 && props.moving) return
    for (const {id,box} of strips.value) {
      const ctx = canvases.get(id)
      if (!ctx || !beginTrack(ctx,box.width,box.height,1)) { ready.value = false; return }
      paintCarouselEdge(ctx,props.geometry,box,props.palettes,props.seeds,props.paper,page)
    }
    previous = page
    ready.value = true
  })
  const stop = watch([()=>props.index,()=>props.moving,()=>props.drag,()=>props.paper],frame.schedule)
  cleanup(() => { stale = true; stop(); frame.cancel() })
  void nextTick(() => {
    if (stale) return
    for (const {id} of strips.value) {
      openTrackCanvas(id,owner.proxy,ctx => {
        if (stale) return
        canvases.set(id,ctx)
        frame.schedule()
      })
    }
  })
},{flush:'post'})
</script>
<template>
  <view class="edges" aria-hidden="true" :style="{opacity:ready && visible ? 1 : 0}">
    <canvas v-for="strip in strips" :key="strip.id" :id="strip.id" type="2d" class="edge" :style="strip.style" />
  </view>
</template>
<style scoped>
.edges { position:absolute; left:0; right:0; top:0; bottom:0; pointer-events:none; }
.edge { position:absolute; pointer-events:none; }
</style>

<script setup lang="ts">
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { openTrackCanvas } from '../native-glass-tracks'

const props = defineProps<{ accent: string; dark: boolean; tabbed: boolean; width: number; height: number }>()
const owner = getCurrentInstance()!
const id = 'workspace-wash-' + owner.uid
let surface: CanvasRenderingContext2D | undefined
let disposed = false

// Four fixed light sources from workspace.scss. The Harmony surface owns its
// resolution. Convert logical coordinates once and never sample page content.
function paint() {
  const ctx = surface
  const { accent, dark, tabbed, width:w, height:h } = props
  if (!ctx || !/^#[a-f0-9]{6}$/i.test(accent) || !(w > 0 && h > 0)) return
  const rgb = [1,3,5].map(i=>parseInt(accent.slice(i,i+2),16)).join(',')
  const { width, height } = ctx.canvas
  if (!width || !height) return
  ctx.save()
  try {
    ctx.clearRect(0,0,width,height)
    ctx.scale(width/w,height/h)
    function light(x:number,y:number,rx:number,ry:number,color:string,opacity:number) {
      if (!ctx) return
      ctx.save()
      try {
        ctx.translate(x,y)
        ctx.scale(1,ry/rx)
        const gradient = ctx.createRadialGradient(0,0,0,0,0,rx)
        gradient.addColorStop(0,'rgba('+color+','+opacity+')')
        gradient.addColorStop(1,'rgba('+color+',0)')
        ctx.fillStyle = gradient
        ctx.fillRect(-rx,-rx,2*rx,2*rx)
      } finally { ctx.restore() }
    }
    light(w,h,w*1.12,Math.min(.48*h,400),rgb,tabbed ? .02 : .01)
    light(0,Math.min(.51*h,440),w*.76,Math.min(.44*h,380),rgb,.01)
    light(0,0,w*.85,Math.min(.42*h,360),dark?'0,0,0':'255,255,255',dark ? .26 : .78)
    light(.98*w,0,w*.92*.96,Math.min(.48*h,410)*.96,rgb,tabbed ? .04 : .03)
  } catch { surface = undefined } finally { ctx.restore() }
}
let revision=0
let retry:ReturnType<typeof setTimeout>|undefined
function suspend() {
  revision++
  clearTimeout(retry)
  surface=undefined
}
function bindSurface() {
  suspend()
  const key=revision
  function bind() {
    if (disposed || key!==revision) return
    openTrackCanvas(id,owner.proxy,ctx=>{
      if (disposed || key!==revision) return
      surface=ctx
      paint()
    })
  }
  void nextTick(bind)
  // Vapor can replace the backing store at the end of the page transition,
  // even when the first binding succeeded with nonzero dimensions.
  retry=setTimeout(bind,640)
}
onMounted(bindSurface)
onPageHide(suspend)
// Enabling glass in Settings can mount this component on an already
// covered page. That new instance never received the preceding hide.
onPageShow(bindSurface)
watch(()=>[props.accent,props.dark,props.tabbed,props.width,props.height],bindSurface,{flush:'post'})
onBeforeUnmount(()=>{ disposed=true; suspend() })
</script>
<template>
  <canvas :id="id" type="2d" class="workspace-wash" :style="{width:width+'px',height:height+'px'}" aria-hidden="true" />
</template>
<style scoped>
.workspace-wash { position:absolute; top:0; left:0; pointer-events:none; }
</style>

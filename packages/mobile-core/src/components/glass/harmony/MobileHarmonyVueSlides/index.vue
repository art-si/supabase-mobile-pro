<script setup lang="ts">
import { previewScenes } from '../../../../utils/glass/models/glass-preview'
import { getCurrentInstance, inject, onBeforeUnmount, onMounted, watch } from 'vue'
import { openTrackCanvas } from '../../../../utils/glass/native/native-glass-tracks'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import MobileGlassCarousel from '../../surfaces/MobileGlassCarousel/index.vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'

const props = defineProps<{ preview?: boolean }>()
const page = defineModel<number>({ required:true })
const slides = props.preview ? previewScenes : [
  { id:'blue', label:'潮汐蓝', color:'#092f52', light:'#45e6e2' },
  { id:'violet', label:'极光紫', color:'#231348', light:'#cda8ff' },
  { id:'amber', label:'落日橙', color:'#522333', light:'#ffc67c' },
  { id:'green', label:'森林绿', color:'#143b32', light:'#94dcb0' },
]
function change(delta:number) {
  page.value = (page.value + delta + slides.length) % slides.length
}
// The web slides use an ellipse centred at 76% 9%, fading to the base
// colour at 68% of the farthest corner. Vapor only supports linear CSS fills.
const owner = getCurrentInstance()!
const theme = inject(systemInsetsKey, null)
const prefix = 'vue-slide-' + owner.uid + '-'
let disposed = false
function draw() {
  slides.forEach((slide,index) => openTrackCanvas(prefix + index, owner.proxy, ctx => {
    if (disposed) return
    const { width, height } = ctx.canvas
    if (!(width > 0 && height > 0)) return
    ctx.save()
    try {
      ctx.scale(width * .76, height * .91)
      const y = .09 / .91
      const gradient = ctx.createRadialGradient(1, y, 0, 1, y, .68 * Math.SQRT2)
      gradient.addColorStop(0, slide.light)
      gradient.addColorStop(1, slide.color)
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 1/.76, 1/.91)
    } finally { ctx.restore() }
  }))
}
onMounted(draw)
watch(() => theme?.value['--mobile-window-width'], draw, { flush:'post' })
onBeforeUnmount(() => { disposed = true })
</script>
<template>
  <view class="gallery">
    <MobileGlassCarousel v-model="page" loop bend :items="slides" :label="preview ? '城市风景' : '渐变色轮播'" :height="preview ? 152 : 154">
      <template #default="{ index }">
        <view class="slide" :style="{ backgroundColor:slides[index].color }">
          <canvas :id="prefix + index" type="2d" aria-hidden="true" class="gradient" />
          <text class="title">{{ slides[index].label }}</text>
        </view>
      </template>
    </MobileGlassCarousel>
    <MobileAction variant="icon" class="arrow previous" aria-label="上一张" @click="change(-1)"><MobileIcon name="back" size="18px" /></MobileAction>
    <MobileAction variant="icon" class="arrow next" aria-label="下一张" @click="change(1)"><MobileIcon name="chevron" size="18px" /></MobileAction>
  </view>
</template>
<style scoped>
.gallery { position:relative; width:100%; }
.slide { position:relative; height:100%; overflow:hidden; border-radius:22px; justify-content:flex-end; padding:18px; }
.gradient { position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none; }
.title { font-size:15px; font-weight:600; color:#fff; line-height:22px; }
.arrow.mobile-action { position:absolute; bottom:2px; width:44px; height:44px; border-radius:22px; background-color:var(--mobile-workspace-surface); }
.previous { left:0; }
.next { right:0; }
</style>

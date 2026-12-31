<script setup lang="ts">
import { computed, inject } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import MobileGlassButtonGroup from '../../actions/MobileGlassButtonGroup/index.vue'

const props = defineProps<{ modelValue:number }>()
const emit = defineEmits<{ 'update:modelValue':[zoom:number] }>()
const theme = inject(systemInsetsKey,null)
const dark = computed(() => theme?.value['--mobile-glass-track'] === '#34353b')
function zoom(id:string) {
  if (id==='in' && props.modelValue<5) emit('update:modelValue',props.modelValue+1)
  if (id==='out' && props.modelValue>1) emit('update:modelValue',props.modelValue-1)
}
</script>

<template>
  <view class="kit-map" data-glass-scene="">
    <!-- The lens can sample just these painted shapes, independently of the label and controls. -->
    <view class="kit-map-decor" data-glass-decor="" aria-hidden="true" :style="{backgroundColor:dark?'#292524':'#e7e5e4'}">
      <view class="kit-water" :style="{backgroundColor:dark?'#0069a8':'#00bcff'}" />
      <view class="kit-park" :style="{backgroundColor:dark?'#007a55':'#00d492'}" />
      <view class="kit-block" :style="{backgroundColor:dark?'#44403b':'#d6d3d1'}" />
      <view class="kit-lower" :style="{backgroundColor:dark?'#44403b':'#d6d3d1'}" />
      <view class="kit-amber" :style="{backgroundColor:dark?'#e17100':'#ffd230'}" />
      <view class="kit-road" :style="{backgroundColor:dark?'#57534d':'#ffffff'}" />
      <view class="kit-street" :style="{backgroundColor:dark?'#57534d':'#ffffff'}" />
    </view>
    <text class="kit-zoom" :style="{color:dark?'#a6a09b':'#79716b'}">Zoom {{modelValue}}</text>
    <MobileGlassButtonGroup label="Map" size="lg" material="clear" vertical :items="[
      {id:'in',label:'Zoom in', icon:'add',glyph:'Plus',disabled:modelValue===5},
      {id:'out',label:'Zoom out',icon:'add',glyph:'Minus',disabled:modelValue===1},
      {id:'center',label:'My location',icon:'locate',glyph:'LocateFixed',separator:true}
    ]" @action="zoom" />
  </view>
</template>

<style scoped>
.kit-map {
  position:relative; display:flex; flex-direction:row; justify-content:flex-end; align-items:center;
  box-sizing:border-box; width:100%; max-width:576px; height:320px; flex-shrink:0;
  padding-right:32px; border-radius:24px; overflow:hidden;
}
.kit-map-decor { position:absolute; top:0; bottom:0; left:0; right:0; pointer-events:none; }
.kit-water { position:absolute; top:0; right:0; width:224px; height:112px; }
.kit-park { position:absolute; bottom:0; right:96px; width:160px; height:144px; }
.kit-block { position:absolute; top:32px; left:32px; width:160px; height:96px; border-radius:12px; }
.kit-lower { position:absolute; bottom:32px; left:32px; width:112px; height:112px; border-radius:12px; }
.kit-amber { position:absolute; bottom:32px; left:176px; width:96px; height:112px; border-radius:12px; }
.kit-road { position:absolute; top:144px; left:0; right:0; height:20px; }
.kit-street { position:absolute; top:0; bottom:0; right:64px; width:20px; }
.kit-zoom { position:absolute; top:48px; left:48px; font-size:14px; line-height:20px; font-weight:600; }
/* #ifdef H5 */
.kit-map { isolation:isolate; }
.kit-map-decor { z-index:-1; }
/* #endif */
</style>

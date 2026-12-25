<script setup lang="ts">
import MobileIcon from './MobileIcon.vue'
import type { MobileIconName } from '../icons'
import type { GlassGlyph } from '../glass-glyphs'
// #ifdef H5
import { glassGlyphs } from '../glass-glyphs'
// #endif

const props = defineProps<{ name:MobileIconName; glyph?:GlassGlyph; size:string; color?:string }>()
// #ifdef APP && VUE3-VAPOR
import { computed, inject, ref } from 'vue'
import { systemInsetsKey } from '../system-insets'
import { useControlGlass } from '../display-settings'
import { nativeGlassGlyph } from '../native-glass-glyph'
const glass=useControlGlass()
const palette=inject(systemInsetsKey,null)
const failed=ref(false)
const source=computed(()=>{
  if (!glass.value || failed.value || !props.glyph) return ''
  const ink=palette?.value['--mobile-workspace-ink']
  const dark=palette?.value['--mobile-glass-track']==='#34353b'
  return nativeGlassGlyph(props.glyph,props.color || ink || (dark?'#fff':'#171717'))
})
// #endif
</script>
<template>
  <!-- #ifdef H5 -->
  <svg v-if="glyph" class="glass-glyph" aria-hidden="true" :width="size" :height="size" viewBox="0 0 24 24"
    stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path :d="glassGlyphs[glyph]" />
  </svg>
  <MobileIcon v-else :name="name" :size="size" />
  <!-- #endif -->
  <!-- #ifndef H5 -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <image v-if="source" :src="source" :style="{width:size,height:size,flexShrink:0}"
    aria-hidden="true" mode="aspectFit" @error="failed=true" />
  <MobileIcon v-else :name="name" :size="size" :color="color" />
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <MobileIcon :name="name" :size="size" />
  <!-- #endif -->
  <!-- #endif -->
</template>

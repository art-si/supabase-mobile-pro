<script setup lang="ts">
import MobileIcon from './MobileIcon.vue'
import type { MobileIconName } from '../icons'
import type { GlassGlyph } from '../glass-glyphs'
// #ifdef H5
import { glassGlyphs } from '../glass-glyphs'
// #endif

defineProps<{ name:MobileIconName; glyph?:GlassGlyph; size:string }>()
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
  <MobileIcon :name="name" :size="size" />
  <!-- #endif -->
</template>

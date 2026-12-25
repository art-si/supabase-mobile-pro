<script setup lang="ts">
import type { CardLightConcentration } from '../glass-surface'
defineProps<{ concentration?: CardLightConcentration }>()
// #ifdef APP-HARMONY
import { useControlGlass } from '../display-settings'
import MobileGlassRim from './MobileGlassRim.vue'
const glass = useControlGlass()
// #endif
</script>

<template>
  <!-- H5 paints this light in the card's existing GlassLayer. -->
  <!-- #ifdef APP-HARMONY -->
  <MobileGlassRim v-if="glass" panel card :card-light="concentration" />
  <!-- #endif -->
</template>

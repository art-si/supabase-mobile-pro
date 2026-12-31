<script setup lang="ts">
import type { CardLightConcentration } from '../../../../utils/glass/render/glass-surface'
defineProps<{ concentration?: CardLightConcentration }>()
// #ifdef APP-ANDROID || APP-HARMONY
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import MobileGlassRim from '../MobileGlassRim/index.vue'
import MobileGlassPanelLight from '../MobileGlassPanelLight/index.vue'
const glass = useControlGlass()
// #endif
</script>

<template>
  <!-- H5 paints this light in the card's existing GlassLayer. -->
  <!-- #ifdef APP-ANDROID || APP-HARMONY -->
  <MobileGlassPanelLight v-if="glass && !concentration" reading />
  <MobileGlassRim v-else-if="glass" panel card :card-light="concentration" />
  <!-- #endif -->
</template>

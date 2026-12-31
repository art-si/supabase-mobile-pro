<script setup lang="ts">
import { computed, inject } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import MobileGlassRim from '../MobileGlassRim/index.vue'

defineProps<{ reading?: boolean }>()
// One non-interactive material below the default slot. The host retains
// its own padding, radius, shadow and hit target. Dark and solid themes
// keep their existing translucent or opaque native fill.
const palette = inject(systemInsetsKey, null)
const glass = useControlGlass()
const paper = computed(() => {
  const vars = palette?.value
  if (!glass.value || !vars?.['--mobile-workspace-accent'] || vars['--mobile-glass-track'] === '#34353b') return
  return vars['--mobile-glass-card-paper'] || vars['--mobile-workspace-surface']
})
</script>

<template>
  <view v-if="paper" class="panel-light" :style="{ backgroundColor: paper }" aria-hidden="true">
    <!-- H5 uses the same frosted surface for menus and reading cards.
         Keep the paper opaque and attenuate only the reflected light. -->
    <MobileGlassRim panel card :style="{ opacity: 0.55 }" />
    <view class="panel-light__edge" />
  </view>
  <MobileGlassRim v-else-if="reading && glass" panel card />
</template>

<style scoped>
.panel-light {
  position: absolute;
  pointer-events: none;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  border-radius: var(--mobile-glass-card-radius, 28px);
  overflow: hidden;
}
.panel-light__edge {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background-image: linear-gradient(to bottom, rgba(22,23,58,0), rgba(22,23,58,.02), rgba(22,23,58,.08));
}
</style>

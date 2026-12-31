<script setup lang="ts">
import { computed, inject } from 'vue'
import { strokeImage } from '../../../utils/glass/native/native-glass-glyph'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
import { useAppearancePreference } from '../../../composables/appearance/appearance-preference'

const paths = {
  mode: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0',
  black: 'M5 4h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M12 17v3m-4 0h8M7 8h4',
  palette: 'M15 19c0 2-1.3 2.5-3.3 2.5A9.5 9.5 0 1 1 21.5 12c0 2-1 2.7-3.1 2.7-2.4 0-3.4 1.2-3.4 4.3ZM7.6 9h.6m3.5-2.5h.6m3.5 2.5h.6M6.5 13.5h.6',
  dock: 'M3.8 7.2 11 3.4a2.2 2.2 0 0 1 2 0l7.2 3.8q1.6.8 0 1.6L13 12.6a2.2 2.2 0 0 1-2 0L3.8 8.8q-1.6-.8 0-1.6ZM3 12.5l8 4.2q1 .5 2 0l8-4.2M3 17l8 4.2q1 .5 2 0l8-4.2',
  motion: 'M21.5 12a5.5 5.5 0 1 1-11 0a5.5 5.5 0 1 1 11 0M4 8h3M2.5 12H6m-2 4h3',
  glass: 'M12 2.5C10 5 5.5 10 5.5 14.5a6.5 6.5 0 1 0 13 0C18.5 10 14 5 12 2.5ZM9 14.5q.1 1.7 1.8 2.7',
  icons: 'M5 3.5h14q1.5 0 1.5 1.5v14q0 1.5-1.5 1.5H5q-1.5 0-1.5-1.5V5Q3.5 3.5 5 3.5ZM8 9h.3m3.5 0H16M8 15h.3m3.5 0H16',
  font: 'M5 20 12 4l7 16M8 14h8',
  scale: 'M2 19l4-10 4 10M4 15h4m3 4 5.5-14L22 19m-8.5-5h6'
}
const props = defineProps<{ kind: keyof typeof paths; label: string }>()
const palette = inject(systemInsetsKey, null)
const { isDark } = useAppearancePreference()
const icon = computed(() => strokeImage(paths[props.kind],
  palette?.value['--mobile-workspace-muted'] || (isDark.value ? '#c1c1c8' : '#505057'), 1.85))
</script>

<template>
  <view class="appearance-heading">
    <image class="appearance-heading__icon" :src="icon" aria-hidden="true" mode="aspectFit" />
    <text class="appearance-heading__title" role="heading" aria-level="2">{{ label }}</text>
    <slot />
  </view>
</template>

<style scoped>
.appearance-heading {
  display: flex; flex-direction: row; align-items: center;
  margin: 20px 0 14px; min-height: 44px;
}
.appearance-heading__icon { flex-shrink: 0; width: 24px; height: 24px; margin-right: 12px; }
.appearance-heading__title {
  flex: 1; min-width: 0; font-size: var(--mobile-type-body, 16px); font-weight: 650;
  line-height: 1.4; color: var(--mobile-workspace-muted, #566174);
}
</style>

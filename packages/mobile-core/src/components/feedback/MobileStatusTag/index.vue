<script setup lang="ts">
import type { MobileStatusTone } from '../../../stores/appearance/theme'

// #ifdef APP-HARMONY && VUE3-VAPOR
import { computed, inject } from 'vue'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import { systemInsetsKey } from '../../../composables/layout/system-insets'

const glass = useControlGlass()
const palette = inject(systemInsetsKey, null)
const lightRim = computed(() => glass.value && palette?.value['--mobile-glass-track'] === '#c6c5c9')
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ label: string; tone: MobileStatusTone; hideDot?: boolean }>()
</script>

<template>
  <view class="status-tag" :class="'status-tag--' + tone">
    <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
    <view v-if="lightRim" class="status-tag__rim" aria-hidden="true">
      <view class="status-tag__shine" />
      <view class="status-tag__shade" />
    </view>
    <!-- #endif -->
    <view v-if="!hideDot" class="status-tag__dot" :class="'status-tag__dot--' + tone" aria-hidden="true" />
    <text class="status-tag__label" :class="'status-tag__label--' + tone">{{ label }}</text>
  </view>
</template>

<style scoped lang="scss">
/* #ifndef APP */
.status-tag {
  box-sizing: border-box;
  flex: 0 0 auto;
  min-width: min(100%, 48px);
  max-width: 100%;
  min-height: max(46rpx, 24px);
  padding: 4px 8px;
  border-radius: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: max(22rpx, 12px, .75rem);
  font-weight: 700;
  line-height: 1.25;
}
.status-tag__label { min-width: 0; overflow-wrap: anywhere; }

.status-tag__dot {
  box-sizing: border-box;
  flex: 0 0 auto;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.88;
}

.status-tag--blue {
  color: var(--tms-primary-strong, var(--smis-primary-strong));
  background: var(--tms-primary-soft, var(--smis-primary-soft));
}

.status-tag--green {
  color: var(--mobile-status-success-color, #087451);
  background: var(--mobile-status-success-background, var(--tms-green-soft, var(--smis-green-soft, #ecfdf5)));
}

.status-tag--orange {
  color: var(--mobile-status-warning-color, #8a4b06);
  background: var(--mobile-status-warning-background, var(--tms-orange-soft, var(--smis-orange-soft, #fffbeb)));
}

.status-tag--red {
  color: var(--tms-red-strong, var(--smis-red-strong));
  background: var(--tms-red-soft, var(--smis-red-soft));
}

.status-tag--gray {
  color: var(--mobile-workspace-muted, #566174);
  background: var(--tms-surface-muted, var(--smis-surface-muted));
}
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.status-tag {
  flex-direction: row;
  flex-shrink: 1;
  min-width: 0;
  align-items: center;
  min-height: 24px;
  padding: 4px 8px;
  /* #ifdef APP-HARMONY */
  position: relative;
  // Vapor adds block padding to the minimum used by the parent row.
  padding-top: 0;
  padding-bottom: 0;
  /* #endif */
  border-radius: 14px;
}
/* #ifdef APP-HARMONY */
// Match the two inset shadows of --lens-rim without adding a layout border.
.status-tag__rim {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  border-radius: 14px;
  overflow: hidden;
  pointer-events: none;
}
.status-tag__shine, .status-tag__shade {
  position: absolute;
  left: 0;
  right: 0;
  pointer-events: none;
}
.status-tag__shine {
  top: 0;
  height: 2px;
  background-image: linear-gradient(to bottom, rgba(255,255,255,.96), rgba(255,255,255,.73), rgba(255,255,255,.36), rgba(255,255,255,.06), rgba(255,255,255,0));
}
.status-tag__shade {
  bottom: 0;
  height: 3px;
  background-image: linear-gradient(to bottom, rgba(40,46,66,0), rgba(40,46,66,.017), rgba(40,46,66,.05), rgba(40,46,66,.09), rgba(40,46,66,.13));
}
.status-tag__dot { opacity: .88; }
/* #endif */
.status-tag__label { font-size: 12px; font-weight: 700; }
.status-tag__dot {
  width: 5px;
  height: 5px;
  margin-right: 5px;
  border-radius: 50%;
}
.status-tag--blue { background-color: var(--mobile-status-accent-background, #eef5ff); }
.status-tag--green { background-color: var(--mobile-status-success-background, #ecfdf5); }
.status-tag--orange { background-color: var(--mobile-status-warning-background, #fffbeb); }
.status-tag--red { background-color: var(--tms-red-soft, #fef2f2); }
.status-tag--gray { background-color: var(--mobile-status-neutral-background, #f2f2f4); }

@each $tone, $foreground in (
  'blue': var(--mobile-status-accent-color, #315ea8),
  'green': var(--mobile-status-success-color, #087451),
  'orange': var(--mobile-status-warning-color, #8a4b06),
  'red': var(--tms-red-strong, #c52228),
  'gray': var(--mobile-workspace-muted, #566174)
) {
  .status-tag__label--#{$tone} { color: $foreground; }
  .status-tag__dot--#{$tone} { background-color: $foreground; }
}
/* #endif */
</style>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ origin: string; destination: string; emphasis?: 'subtitle' | 'value' }>()
const sizeClass = computed(() => props.emphasis ? 'mobile-route__size--' + props.emphasis : '')
</script>

<template>
  <view class="mobile-route">
    <text class="mobile-route__station" :class="sizeClass">{{ origin }}</text>
    <view class="mobile-route__destination">
      <text class="mobile-route__description">至</text>
      <text class="mobile-route__arrow" :class="sizeClass" aria-hidden="true">→</text>
      <text class="mobile-route__station" :class="sizeClass">{{ destination }}</text>
    </view>
  </view>
</template>

<style scoped lang="scss">
/* #ifndef APP */
.mobile-route {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  min-width: 0;
  gap: 2px 8px;
  color: var(--mobile-route-ink, var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong))));
  font-size: var(--mobile-route-size, max(31rpx, 16px, 1rem));
  font-weight: 720;
  letter-spacing: -0.01em;
  line-height: 1.35;
}

.mobile-route__station, .mobile-route__destination {
  min-width: 0;
  max-width: 100%;
}
.mobile-route__station {
  overflow-wrap: anywhere;
  text-wrap: var(--mobile-route-wrap, wrap);
}
.mobile-route__destination { display: flex; align-items: baseline; gap: 8px; }
.mobile-route__description {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  overflow: hidden;
}

.mobile-route__arrow {
  flex: none;
  color: var(--mobile-route-accent, var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))));
  font-weight: 600;
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-route, .mobile-route__destination {
  display: flex;
  flex-direction: row;
  align-items: center;
  min-width: 0;
  flex-shrink: 1;
}
.mobile-route { flex-wrap: wrap; }
.mobile-route__station {
  color: var(--mobile-route-ink, #172033);
  font-size: var(--mobile-route-size, 16px);
  font-weight: 700;
  flex-shrink: 1;
}
.mobile-route__arrow { margin: 0 8px; color: var(--mobile-route-accent, var(--mobile-workspace-accent, #0f766e)); font-size: var(--mobile-route-size, 16px); }
/* #ifdef APP-HARMONY */
.mobile-route__station, .mobile-route__arrow { line-height: 1.35; }
.mobile-route__arrow { font-weight: 600; }
/* #endif */
.mobile-route__size--subtitle { font-size: var(--mobile-type-subtitle, 18px); }
.mobile-route__size--value { font-size: var(--mobile-type-value, 22px); }
.mobile-route__description { position: absolute; width: 1px; height: 1px; opacity: 0; }
/* #endif */
</style>

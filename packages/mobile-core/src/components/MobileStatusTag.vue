<script setup lang="ts">
import type { MobileStatusTone } from '../theme'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ label: string; tone: MobileStatusTone; hideDot?: boolean }>()
</script>

<template>
  <view class="status-tag" :class="'status-tag--' + tone">
    <view v-if="!hideDot" class="status-tag__dot" :class="{ 'status-tag__dot--accent': tone === 'blue' }" aria-hidden="true" />
    <text class="status-tag__label" :class="{ 'status-tag__label--accent': tone === 'blue' }">{{ label }}</text>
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
  border-radius: 14px;
}
.status-tag__label { color: var(--mobile-status-foreground, #566174); font-size: 12px; font-weight: 700; }
.status-tag__dot {
  width: 5px;
  height: 5px;
  margin-right: 5px;
  border-radius: 50%;
  background-color: var(--mobile-status-foreground, #566174);
}
.status-tag--blue {
  background-color: var(--mobile-status-accent-background, #eef5ff);
}
.status-tag__label--accent { color: var(--mobile-status-accent-color, #315ea8); }
.status-tag__dot--accent { background-color: var(--mobile-status-accent-color, #315ea8); }
.status-tag--green { --mobile-status-foreground: var(--mobile-status-success-color, #087451); background-color: var(--mobile-status-success-background, #ecfdf5); }
.status-tag--orange { --mobile-status-foreground: var(--mobile-status-warning-color, #8a4b06); background-color: var(--mobile-status-warning-background, #fffbeb); }
.status-tag--red { --mobile-status-foreground: #c52228; background-color: #fef2f2; }
.status-tag--gray { background-color: #f2f2f4; }
/* #endif */
</style>

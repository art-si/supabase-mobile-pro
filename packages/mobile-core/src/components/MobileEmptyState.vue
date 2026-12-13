<script setup lang="ts">
import type { MobileIconName } from '../icons'
import MobileIcon from './MobileIcon.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
withDefaults(defineProps<{
  icon: MobileIconName
  title: string
  description?: string
  announce?: 'status' | 'alert'
  showActions?: boolean
  density?: 'regular' | 'compact'
}>(), { announce: 'status', showActions: false, density: 'regular' })
</script>

<template>
  <view class="mobile-empty" :class="{ 'mobile-empty--compact': density === 'compact' }">
    <view class="mobile-empty__copy" :role="announce">
      <slot name="illustration">
        <view class="mobile-icon-box mobile-empty__icon" aria-hidden="true"><MobileIcon :name="icon" size="22px" tone="accent" /></view>
      </slot>
      <text class="mobile-empty__title" role="heading" aria-level="2">{{ title }}</text>
      <text v-if="description" class="mobile-empty__description">{{ description }}</text>
    </view>
    <view v-if="showActions" class="mobile-empty__actions"><slot /></view>
    <slot v-else />
  </view>
</template>

<style scoped lang="scss">
.mobile-empty {
  /* #ifdef APP */
  display: flex;
  flex-direction: column;
  align-items: center;
  /* #endif */
  /* #ifndef APP */
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  justify-content: center;
  gap: 12px;
  /* #endif */
  min-width: 0;
  padding: 32px var(--mobile-workspace-card-padding, 16px);
  text-align: center;
}

// Inline/sheet states should not add the vertical space of an empty page.
.mobile-empty--compact {
  padding-top: 16px;
  padding-bottom: 16px;
}

.mobile-empty__copy {
  width: 100%;
  /* #ifdef APP */
  display: flex;
  flex-direction: column;
  align-items: center;
  align-self: stretch;
  /* #endif */
  /* #ifndef APP */
  display: grid;
  justify-items: center;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  overflow-wrap: anywhere;
  /* #endif */
  min-width: 0;
  text-align: center;
}

.mobile-empty__actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  align-self: stretch;
  width: 100%;
  min-width: 0;
  /* #ifndef APP */
  gap: 12px;
  /* #endif */
  /* #ifdef APP */
  margin-top: 12px;
  /* #endif */
}

.mobile-empty__icon {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  background: var(--tms-primary-soft, var(--smis-primary-soft));
  /* #ifdef APP-HARMONY */
  background-color: var(--mobile-directory-subtle, var(--tms-primary-soft, var(--smis-primary-soft)));
  /* #endif */
}

.mobile-empty__title {
  width: 100%;
  text-align: center;
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong)));
  /* #ifdef APP */
  font-size: var(--mobile-type-heading, 16px);
  margin-top: 8px;
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-type-heading, 1rem);
  text-wrap: balance;
  /* #endif */
  font-weight: 700;
  line-height: 1.4;
}

.mobile-empty__description {
  text-align: center;
  max-width: var(--mobile-empty-description-width, 240px);
  /* #ifdef APP */
  font-size: var(--mobile-type-label, 13px);
  margin-top: 8px;
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-type-label, .8125rem);
  text-wrap: pretty;
  white-space: pre-line;
  /* #endif */
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-text-muted, var(--smis-muted))));
  line-height: 1.55;
}
</style>

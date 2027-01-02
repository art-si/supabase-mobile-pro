<script setup lang="ts">
import MobileIcon from '../../base/MobileIcon/index.vue'
import type { MobileIconName } from '../../../assets/icons/icons'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileInlineLabel from '../../forms/MobileInlineLabel/index.vue'
import { activateActionKey, preventActionKey } from '../../../utils/forms/action-keyboard'
import { useNativeLabelFont } from '../../../composables/layout/system-insets'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const labelFont = useNativeLabelFont()
defineProps<{ title: string; icon?: MobileIconName; description?: string; actionLabel?: string; inline?: boolean }>()
defineEmits<{ action: [] }>()
</script>

<template>
  <view class="mobile-section-heading" :class="{ 'mobile-section-heading--stacked': !inline }">
    <view v-if="icon" class="mobile-section-heading__icon" aria-hidden="true">
      <!-- #ifdef APP-HARMONY -->
      <MobileIcon :name="icon" size="17px" tone="heading" />
      <!-- #endif -->
      <!-- #ifndef APP-HARMONY -->
      <MobileIcon :name="icon" size="17px" tone="accent" />
      <!-- #endif -->
    </view>
    <view class="mobile-section-heading__copy">
      <text class="mobile-section-heading__title" :style="labelFont" role="heading" aria-level="2">{{ title }}</text>
      <text v-if="description" class="mobile-section-heading__description" :style="labelFont">{{ description }}</text>
    </view>
    <!-- #ifdef APP -->
    <view v-if="actionLabel" class="mobile-section-heading__action" role="button" tabindex="0" :aria-label="actionLabel"
      hover-class="mobile-action--pressed" @click="$emit('action')"
      @keydown="preventActionKey" @keyup="activateActionKey($event, () => $emit('action'))">
      <text class="mobile-section-heading__link">{{ actionLabel }}</text>
      <text class="mobile-section-heading__arrow" aria-hidden="true">→</text>
    </view>
    <!-- #endif -->
    <!-- #ifndef APP -->
    <MobileAction v-if="actionLabel" class="mobile-section-heading__action" variant="link" :aria-label="actionLabel" @click="$emit('action')">
      <MobileInlineLabel :label="actionLabel" icon="arrow-right" icon-position="end" />
    </MobileAction>
    <!-- #endif -->
  </view>
</template>

<style scoped lang="scss">
.mobile-section-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
  gap: var(--mobile-heading-line-gap, 0px) var(--mobile-space-2, 8px);
}

.mobile-section-heading__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 11px;
  background-color: var(--mobile-workspace-accent-surface, #e6f2ef);
  /* #ifdef APP && VUE3-VAPOR */
  margin-right: 8px;
  /* #endif */
}

.mobile-section-heading__copy {
  /* #ifdef APP */
  display: flex;
  flex-direction: column;
  /* #endif */
  /* #ifndef APP */
  display: grid;
  /* #endif */
  flex: 1 1 132px;
  min-width: 0;
  /* #ifndef APP */
  gap: 3px;
  /* #endif */
  overflow-wrap: anywhere;
}

.mobile-section-heading__title {
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong)));
  /* #ifdef APP */
  font-size: var(--mobile-type-heading, 16px);
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-type-heading, max(16px, 1rem));
  /* #endif */
  font-weight: 700;
  line-height: 1.35;
}

.mobile-section-heading__description {
  color: var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary)));
  /* #ifdef APP */
  font-size: var(--mobile-type-label, 13px);
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-type-label, max(13px, .8125rem));
  /* #endif */
  line-height: 1.45;
}

.mobile-section-heading__action {
  --mobile-action-link-color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  min-width: 44px;
  /* #ifndef APP */
  max-width: 100%;
  /* #endif */
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-section-heading { flex-direction: row; }
// A sibling status must centre on the heading itself. Vapor lays out the
// margin as part of the heading, so only standalone headings reserve it.
.mobile-section-heading--stacked { margin-bottom: var(--mobile-section-heading-gap, 8px); }
.mobile-section-heading__title { color: var(--mobile-workspace-ink, #172033); }
.mobile-section-heading__description { margin-top: 3px; color: var(--mobile-workspace-muted, #566174); }
.mobile-section-heading__action {
  display: flex;
  flex-direction: row;
  min-height: 44px;
  justify-content: center;
  align-items: center;
  background-color: transparent;
  border-width: 0;
}
.mobile-section-heading__link, .mobile-section-heading__arrow {
  color: var(--mobile-workspace-accent, #0f766e);
  font-size: var(--mobile-type-label, 13px);
}
.mobile-section-heading__link { font-weight: 700; }
.mobile-section-heading__arrow { margin-left: 6px; }
.mobile-section-heading { margin-left: var(--mobile-heading-inset, 0px); }
.mobile-section-heading__description {
  font-weight: var(--mobile-section-description-weight, 400);
  letter-spacing: var(--mobile-section-description-spacing, 0px);
}
.mobile-section-heading__title {
  color: var(--mobile-heading-ink, var(--mobile-workspace-ink, #172033));
  font-weight: var(--mobile-heading-weight, 700);
}
/* #endif */
</style>

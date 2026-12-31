<script setup lang="ts">
import { computed } from 'vue'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
// #endif
import type { MobileIconName } from '../../../assets/icons/icons'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileActionPair from '../../actions/MobileActionPair/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{
  icon: MobileIconName
  title: string
  description?: string
  announce?: 'status' | 'alert'
  showActions?: boolean
  actionLabel?: string
  alternativeLabel?: string
  density?: 'regular' | 'compact'
}>(), { announce: 'status', showActions: false, density: 'regular' })
defineEmits<{ action: []; alternative: [] }>()

// #ifdef APP-HARMONY && VUE3-VAPOR
const palette = inject(systemInsetsKey, null)
// #endif
const illustrationInk = computed(() => {
  if (props.announce !== 'alert' && props.icon !== 'warning') return 'var(--mobile-workspace-accent, #0f766e)'
  // #ifdef APP-HARMONY && VUE3-VAPOR
  // Vapor's inline background and border paints cannot follow nested fallbacks.
  const ink = palette?.value['--mobile-empty-alert-ink']
  if (ink) return ink
  // #endif
  return 'var(--mobile-action-danger, var(--tms-red-strong, #b42331))'
})
</script>

<template>
  <view class="mobile-empty" :class="{ 'mobile-empty--compact': density === 'compact' }">
    <view class="mobile-empty__copy" :role="announce">
      <slot name="illustration">
        <view class="mobile-icon-box mobile-empty__icon" :class="{ 'mobile-empty__icon--compact': density === 'compact' }" aria-hidden="true">
          <view class="mobile-empty__shape" :class="{
            'mobile-empty__shape--compact': density === 'compact',
            'mobile-empty__shape--round': density !== 'compact' && (icon === 'search' || icon === 'location')
          }" :style="{ backgroundColor: illustrationInk }" />
          <template v-if="density !== 'compact'">
            <view class="mobile-empty__dot" :style="{ backgroundColor: illustrationInk }" />
            <view class="mobile-empty__ring" :style="{ borderColor: illustrationInk }" />
            <view class="mobile-empty__dash" :style="{ backgroundColor: illustrationInk }" />
          </template>
          <MobileIcon :name="icon" :size="density === 'compact' ? '22px' : '36px'" :color="illustrationInk" />
        </view>
      </slot>
      <text class="mobile-empty__title" role="heading" aria-level="2">{{ title }}</text>
      <text v-if="description" class="mobile-empty__description">{{ description }}</text>
    </view>
    <view v-if="actionLabel && alternativeLabel" class="mobile-empty__actions mobile-empty__actions--pair">
      <MobileActionPair compact>
        <template #leading>
          <MobileAction tone="primary" block @click="$emit('action')">
            <text class="mobile-empty__button-text mobile-empty__button-text--primary">{{ actionLabel }}</text>
          </MobileAction>
        </template>
        <template #trailing>
          <MobileAction class="mobile-empty__alternative" variant="link" block @click="$emit('alternative')">
            <text class="mobile-empty__button-text">{{ alternativeLabel }}</text>
          </MobileAction>
        </template>
      </MobileActionPair>
    </view>
    <view v-else-if="showActions || actionLabel" class="mobile-empty__actions">
      <MobileAction v-if="actionLabel" variant="link" @click="$emit('action')">{{ actionLabel }}</MobileAction>
      <slot v-else />
    </view>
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

.mobile-empty__actions--pair {
  max-width: 248px;
  align-self: center;
  --mobile-action-primary-radius: 22px;
}
.mobile-empty__alternative.mobile-action {
  min-height: var(--mobile-workspace-action-height, 44px);
}
.mobile-empty__button-text {
  color: var(--mobile-workspace-accent, var(--tms-primary-strong, #126f64));
  font-size: var(--mobile-type-name, 14px);
  line-height: 1.4;
  font-weight: 600;
  text-align: center;
}
.mobile-empty__button-text--primary { color: var(--mobile-workspace-on-accent, #fff); }

.mobile-empty__icon {
  position: relative;
  width: 96px;
  height: 88px;
  /* #ifndef APP && VUE3-VAPOR */
  max-width: 100%;
  /* #endif */
}
.mobile-empty__icon--compact { width: 44px; height: 44px; }
.mobile-empty__shape {
  position: absolute;
  top: 12px;
  left: 16px;
  width: 64px;
  height: 64px;
  border-radius: 21px;
  transform: rotate(-9deg);
  opacity: .13;
}
.mobile-empty__shape--round { border-radius: 32px; }
.mobile-empty__shape--compact {
  top: 0;
  left: 0;
  width: 44px;
  height: 44px;
  border-radius: 14px;
  transform: rotate(0deg);
}
.mobile-empty__dot, .mobile-empty__ring, .mobile-empty__dash {
  position: absolute;
  opacity: .5;
}
.mobile-empty__dot {
  left: 7px;
  top: 21px;
  width: 5px;
  height: 5px;
  border-radius: 3px;
}
.mobile-empty__ring {
  right: 3px;
  top: 17px;
  width: 9px;
  height: 9px;
  border-width: 2px;
  border-style: solid;
  border-radius: 6px;
}
.mobile-empty__dash {
  left: 8px;
  bottom: 13px;
  width: 12px;
  height: 3px;
  border-radius: 2px;
  transform: rotate(-42deg);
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
  /* #ifdef APP-HARMONY && VUE3-VAPOR */
  letter-spacing: var(--mobile-empty-description-spacing, 0px);
  /* #endif */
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

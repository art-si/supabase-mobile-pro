<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
// #endif

import { computed } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
import { useControlGlass } from '../display-settings'
import MobileGlassRim from './MobileGlassRim.vue'
const systemInsets = inject(systemInsetsKey, useSystemInsets, true)
const glass = useControlGlass()
// #endif
import { activateActionKey, preventActionKey } from '../action-keyboard'
import MobileIcon from './MobileIcon.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{ message: string; title?: string; retryText?: string; inline?: boolean }>(), {
  title: '暂时无法读取数据',
  retryText: '重试'
})
const emit = defineEmits<{ retry: [] }>()
// Reading panels use the same solid backing and single reflection as
// GlassCard. Leave compact notices and non-glass layouts in their host theme.
const panelStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (props.inline || !glass.value) return
  const vars = systemInsets.value
  if (!vars['--mobile-workspace-surface'] || !vars['--mobile-workspace-accent']) return
  return {
    position: 'relative' as const,
    backgroundImage: 'none',
    backgroundColor: vars['--mobile-glass-card-paper'] || vars['--mobile-workspace-surface'],
    borderBottomColor: vars['--mobile-glass-track'] === '#34353b' ? 'rgba(0,0,0,.22)' : 'transparent'
  }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return undefined
  // #endif
})
const copyStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (props.inline) {
    const size = Number.parseFloat(systemInsets.value['--mobile-type-label'] || '13')
    return { flexBasis: size * 10 + 8 + 'px' }
  }
  // #endif
  return undefined
})

function retry() {
  emit('retry')
}
</script>

<template>
  <view class="mobile-load-error" :class="{ 'mobile-load-error--inline': inline, 'mobile-load-error--panel': !inline }" :style="panelStyle">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="panelStyle" class="mobile-load-error__material" aria-hidden="true">
      <MobileGlassRim panel card />
      <view v-if="systemInsets['--mobile-glass-track'] !== '#34353b'" class="mobile-load-error__shade" />
    </view>
    <!-- #endif -->
    <view v-if="!inline" class="mobile-icon-box mobile-load-error__icon" aria-hidden="true"><MobileIcon name="notice" size="20px" color="var(--tms-orange-strong, var(--smis-orange-strong))" /></view>
    <view class="mobile-load-error__body" :class="{ 'mobile-load-error__body--inline': inline }">
      <view class="mobile-load-error__copy" :class="{ 'mobile-load-error__copy--inline': inline }" :style="copyStyle" role="alert">
        <text class="mobile-load-error__title">{{ title }}</text>
        <text class="mobile-load-error__message">{{ message }}</text>
      </view>
      <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
        class="mobile-action mobile-action--link mobile-load-error__retry"
        :class="{ 'mobile-load-error__retry--inline': inline, 'mobile-load-error__retry--panel': !inline }"
        role="button"
        tabindex="0"
        hover-class="mobile-action--pressed"
        @click="retry"


      ><text class="mobile-load-error__retry-label">{{ retryText }}</text></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
        class="mobile-action mobile-action--link mobile-load-error__retry"
        :class="{ 'mobile-load-error__retry--inline': inline }"
        role="button"
        tabindex="0"
        hover-class="mobile-action--pressed"
        @click="retry"
        @keydown="preventActionKey"
        @keyup="activateActionKey($event, retry)"
      ><text class="mobile-load-error__retry-label">{{ retryText }}</text></button>
<!-- #endif -->
    </view>
  </view>
</template>

<style scoped lang="scss">
.mobile-load-error {
  /* #ifdef APP */
  display: flex;
  flex-direction: row;
  /* #endif */
  /* #ifndef APP */
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  /* #endif */
  /* #ifndef APP && VUE3-VAPOR */
  gap: 12px;
  /* #endif */
  margin-bottom: 12px;
  padding: 14px var(--mobile-workspace-card-padding, 14px) 8px;
  border: 1px solid var(--mobile-workspace-line, var(--tms-line, var(--smis-line)));
  border-radius: var(--mobile-workspace-card-radius, 16px);
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
}

.mobile-load-error__icon {
  /* #ifdef APP && VUE3-VAPOR */
  margin-right: 12px;
  /* #endif */
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  color: var(--tms-orange-strong, var(--smis-orange-strong));
  background: var(--tms-orange-soft, var(--smis-orange-soft));
}

.mobile-load-error__body {
  /* #ifdef APP */
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  /* #endif */
}

.mobile-load-error__copy {
  /* #ifdef APP */
  display: flex;
  flex-direction: column;
  font-size: var(--mobile-type-label, 14px);
  /* #endif */
  /* #ifndef APP */
  display: grid;
  font-size: var(--mobile-type-label, .875rem);
  /* #endif */
  min-width: 0;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 4px;
  /* #endif */
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-text-muted, var(--smis-muted))));
  line-height: 1.45;
  /* #ifndef APP && VUE3-VAPOR */
  overflow-wrap: anywhere;
  /* #endif */
}

.mobile-load-error__title {
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong)));
  /* #ifdef APP */
  font-size: var(--mobile-type-action, 15px);
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-type-action, .9375rem);
  /* #endif */
  font-weight: 700;
  line-height: 1.45;
}

.mobile-load-error__message {
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-text-muted, var(--smis-muted))));
  /* #ifdef APP */
  font-size: var(--mobile-type-label, 14px);
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-type-label, .875rem);
  /* #endif */
  line-height: 1.45;
  /* #ifdef APP && VUE3-VAPOR */
  margin-top: 4px;
  /* #endif */
}

.mobile-load-error__retry-label {
  color: var(--mobile-action-link-color, var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))));
  /* #ifdef APP */
  font-size: var(--mobile-action-link-font-size, var(--mobile-type-label, 13px));
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-action-link-font-size, var(--mobile-type-label, .8125rem));
  /* #endif */
  font-weight: 700;
  line-height: 1.25;
}

/* #ifdef APP && VUE3-VAPOR */
.mobile-load-error__retry--panel {
  padding: 0;
  align-self: flex-start;
}
/* #endif */
.mobile-load-error__retry {
  --mobile-action-link-padding: 0;
  min-width: 44px;
  min-height: var(--tms-control-height, var(--smis-control-height, 44px));
  justify-content: flex-start;
  /* #ifdef H5 */
  scroll-margin-block: 8px;
  /* #endif */
}

.mobile-load-error--inline {
  /* #ifndef APP */
  grid-template-columns: minmax(0, 1fr);
  /* #endif */
  padding: 0 8px 0 14px;
  border: 0;
  box-shadow: inset 0 0 0 1px var(--mobile-workspace-line, var(--tms-line, var(--smis-line)));
}

.mobile-load-error__body.mobile-load-error__body--inline {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-start;
  /* #ifndef APP && VUE3-VAPOR */
  column-gap: 8px;
  /* #endif */
}

.mobile-load-error__copy.mobile-load-error__copy--inline {
  /* #ifdef APP */
  flex: 1 1 140px;
  /* #endif */
  /* #ifndef APP */
  flex: 1 1 10em;
  /* #endif */
  padding-top: 11px;
  padding-bottom: 11px;
}
.mobile-load-error__retry.mobile-load-error__retry--inline {
  --mobile-action-link-padding: 0 8px;
  flex: none;
  justify-content: center;
  /* #ifndef APP && VUE3-VAPOR */
  outline-offset: -2px;
  /* #endif */
}

/* #ifdef APP && VUE3-VAPOR */
// Clip the inset separately from the card's outer shadow. The canvas is
// height-limited on long messages, so anchor the lower rim to the panel.
.mobile-load-error__material {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  pointer-events: none;
  border-radius: var(--mobile-glass-card-radius, 28px);
  overflow: hidden;
}
.mobile-load-error__shade {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background-image: linear-gradient(to bottom, rgba(22,23,58,0), rgba(22,23,58,.03), rgba(22,23,58,.072), rgba(22,23,58,.10));
}
.mobile-load-error--inline {
  box-sizing: border-box;
  padding-left: 13px;
  padding-right: 7px;
  border: 1px solid var(--mobile-workspace-line, var(--tms-line, var(--smis-line)));
}
.mobile-load-error__body.mobile-load-error__body--inline { margin-left: -4px; margin-right: -4px; }
.mobile-load-error__copy.mobile-load-error__copy--inline { box-sizing: border-box; padding-left: 4px; padding-right: 4px; }
.mobile-load-error__retry.mobile-load-error__retry--inline { margin-left: 4px; margin-right: 4px; }
/* #endif */

/* #ifdef H5 */
:global(uni-page-body:has(.bottom-nav) .mobile-load-error__retry) {
  scroll-margin-block-end: calc(8px + var(--mobile-nav-height, 0px));
}
/* #endif */
</style>

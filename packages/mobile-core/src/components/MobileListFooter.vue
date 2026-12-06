<script setup lang="ts">
// #ifdef H5
import { onBeforeUnmount, ref, watch } from 'vue'
// #endif
import MobileAction from './MobileAction.vue'
import MobileLoadError from './MobileLoadError.vue'
import MobileLoadingStatus from './MobileLoadingStatus.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })

const props = defineProps<{
  loading?: boolean
  finished?: boolean
  count?: number
  total?: number
  canLoadMore?: boolean
  autoLoad?: boolean
  autoLoadKey?: string | number
  error?: string
  errorTitle?: string
  retryText?: string
  loadingLabel?: string
  moreText?: string
}>()
const emit = defineEmits<{ more: [automatic?: boolean] }>()

// #ifdef H5
const container = ref<HTMLElement>()
let keyboardRequest: AbortController | undefined
let requestedKey: string | number | undefined
let hasRequestedKey = false

// Opt in for Web pages whose native reach-bottom hook is unavailable. A cursor
// key prevents a stationary footer from repeatedly requesting the same page.
watch([
  container, () => props.autoLoad, () => props.autoLoadKey, () => props.count,
  () => props.canLoadMore, () => props.loading, () => props.error
], (_, __, onCleanup) => {
  const element = container.value
  if (!element) {
    // Loading/error renders may briefly detach this same footer. Keep its
    // cursor gate until the list actually crosses an empty-cursor boundary.
    if (props.autoLoadKey === '' || (!props.canLoadMore && props.count === 0))
      hasRequestedKey = false
    return
  }
  if (!props.autoLoad || !props.canLoadMore || props.loading || props.error ||
      typeof IntersectionObserver === 'undefined') return
  const key = props.autoLoadKey ?? props.count
  if (hasRequestedKey && requestedKey === key) return
  let active = true
  const observer = new IntersectionObserver(entries => {
    if (!active || !entries.some(entry => entry.isIntersecting) || !element.isConnected ||
        !props.canLoadMore || props.loading || props.error) return
    requestedKey = key
    hasRequestedKey = true
    observer.disconnect()
    emit('more', true)
  }, { rootMargin: '0px 0px 64px 0px' })
  observer.observe(element)
  onCleanup(() => { active = false; observer.disconnect() })
}, { immediate: true, flush: 'post' })

function stopRestoringFocus() {
  keyboardRequest?.abort()
  keyboardRequest = undefined
}

watch([() => props.loading, () => props.error], ([loading, error]) => {
  if (loading || !keyboardRequest) return
  stopRestoringFocus()
  if (!error || !document.hasFocus() || document.activeElement !== document.body) return
  const retry = container.value?.querySelector<HTMLElement>('.mobile-load-error__retry')
  retry?.focus({ preventScroll: true })
  retry?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}, { flush: 'post' })

onBeforeUnmount(stopRestoringFocus)

function rememberKeyboardRequest(event: KeyboardEvent) {
  if ((event.key !== 'Enter' && event.key !== ' ') || event.target !== document.activeElement) return
  stopRestoringFocus()
  keyboardRequest = new AbortController()
  const options = { capture: true, signal: keyboardRequest.signal }
  document.addEventListener('focusin', stopRestoringFocus, options)
  document.addEventListener('pointerdown', stopRestoringFocus, options)
}
// #endif
</script>

<template>
  <!-- #ifdef H5 -->
  <div v-if="error || loading || canLoadMore || (finished && count)" ref="container" @keyup.capture="rememberKeyboardRequest">
  <!-- #endif -->
    <MobileLoadError v-if="error && !loading" inline :message="error" :title="errorTitle" :retry-text="retryText" @retry="$emit('more')" />
    <view v-else-if="loading || canLoadMore || (finished && count)" class="mobile-list-footer">
      <slot v-if="loading" name="loading">
        <MobileLoadingStatus :label="loadingLabel || '正在加载更多…'" />
      </slot>
      <view v-else-if="finished && count" class="mobile-inline-pair mobile-list-footer__summary" role="status">
        <view class="mobile-list-footer__line" aria-hidden="true" />
        <text class="mobile-list-footer__count">{{ total !== undefined && count < total ? '已加载' : '已加载全部' }} {{ count }} 条</text>
        <view class="mobile-list-footer__line" aria-hidden="true" />
      </view>
      <MobileAction v-else variant="link" @click="$emit('more')">{{ moreText || '加载更多' }}</MobileAction>
    </view>
  <!-- #ifdef H5 -->
  </div>
  <!-- #endif -->
</template>

<style scoped lang="scss">
.mobile-list-footer {
  --mobile-loading-gap: 8px;
  --mobile-loading-size: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tms-control-height, var(--smis-control-height, 44px));
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-text-muted)));
  font-size: var(--mobile-type-label, max(13px, .8125rem));
}

.mobile-list-footer__summary { --mobile-inline-pair-gap: 8px; }
/* #ifdef APP && VUE3-VAPOR */
.mobile-list-footer__count {
  min-width: 0;
  flex-shrink: 1;
  margin-left: 8px;
  margin-right: 8px;
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-text-muted)));
  font-size: var(--mobile-type-label, 13px);
  line-height: 1.25;
}
/* #endif */
.mobile-list-footer__line {
  flex-shrink: 0;
  width: 18px;
  height: 1px;
  background: var(--mobile-workspace-line, var(--tms-line, var(--smis-line)));
}
</style>

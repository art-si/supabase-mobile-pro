<script setup lang="ts">
// #ifdef H5 || MP-WEIXIN
import { ref, watch } from 'vue'
// #endif
// #ifdef H5
import { onBeforeUnmount } from 'vue'
// #endif
// #ifdef MP-WEIXIN
import { getCurrentInstance, onMounted } from 'vue'
// #endif
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileLoadError from '../MobileLoadError/index.vue'
import MobileLoadingStatus from '../MobileLoadingStatus/index.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })

const props = defineProps<{
  loading?: boolean
  finished?: boolean
  count?: number
  total?: number
  summaryText?: string
  canLoadMore?: boolean
  /** Keep the last row stationary while a refresh or an open sheet disables pagination. */
  reserveSpace?: boolean
  autoLoad?: boolean
  autoLoadKey?: string | number
  error?: string
  errorTitle?: string
  retryText?: string
  loadingLabel?: string
  moreText?: string
}>()
const emit = defineEmits<{ more: [automatic?: boolean] }>()

// #ifdef H5 || MP-WEIXIN
let requestedKey: string | number | undefined
let hasRequestedKey = false
function canRequest(key: string | number | undefined) {
  return props.autoLoad && props.canLoadMore && !props.loading && !props.error &&
    (!hasRequestedKey || requestedKey !== key)
}
function requestNext(key: string | number | undefined) {
  if (!canRequest(key) || key !== (props.autoLoadKey ?? props.count)) return
  requestedKey = key
  hasRequestedKey = true
  emit('more', true)
}
watch([() => props.autoLoadKey ?? props.count, () => props.count, () => props.canLoadMore], ([key, count, more], [previousKey, previousCount]) => {
  if (key !== previousKey || (count ?? 0) < (previousCount ?? 0) || (!more && !count)) hasRequestedKey = false
}, { flush: 'sync' })
// #endif

// #ifdef MP-WEIXIN
const scope = getCurrentInstance()?.proxy
const mounted = ref(false)
onMounted(() => { mounted.value = true })
watch([mounted, () => props.autoLoad, () => props.autoLoadKey, () => props.count,
  () => props.canLoadMore, () => props.loading, () => props.error], (_, __, onCleanup) => {
  const key = props.autoLoadKey ?? props.count
  if (!mounted.value || !scope || !canRequest(key)) return
  let active = true
  const observer = uni.createIntersectionObserver(scope)
  observer.relativeToViewport({ bottom: 64 }).observe('.mobile-list-footer', entry => {
    if (active && entry.intersectionRatio > 0) requestNext(key)
  })
  onCleanup(() => { active = false; observer.disconnect() })
}, { flush: 'post' })
// #endif

// #ifdef H5
const container = ref<HTMLElement>()
let pendingFocus: AbortController | undefined

// Opt in for Web pages whose native reach-bottom hook is unavailable. A cursor
// key prevents a stationary footer from repeatedly requesting the same page.
watch([
  container, () => props.autoLoad, () => props.autoLoadKey, () => props.count,
  () => props.canLoadMore, () => props.loading, () => props.error
], (_, __, onCleanup) => {
  const element = container.value
  const key = props.autoLoadKey ?? props.count
  if (!element || !canRequest(key) || typeof IntersectionObserver === 'undefined') return
  let active = true
  const observer = new IntersectionObserver(entries => {
    if (!active || !entries.some(entry => entry.isIntersecting) || !element.isConnected ||
        !props.canLoadMore || props.loading || props.error) return
    observer.disconnect()
    requestNext(key)
  }, { rootMargin: '0px 0px 64px 0px' })
  observer.observe(element)
  onCleanup(() => { active = false; observer.disconnect() })
}, { immediate: true, flush: 'post' })

function stopRestoringFocus() {
  pendingFocus?.abort()
  pendingFocus = undefined
}

// Moving focus to the footer can scroll it into view and trigger pagination
// before Enter is released. Capture the focused control before Vue replaces
// it, whether the request came from the button or from the scroll observer.
watch([() => props.loading, () => props.error], ([loading, error]) => {
  if ((!loading && !error) || pendingFocus || !container.value?.contains(document.activeElement)) return
  pendingFocus = new AbortController()
  const options = { capture: true, signal: pendingFocus.signal }
  document.addEventListener('focusin', stopRestoringFocus, options)
  document.addEventListener('pointerdown', stopRestoringFocus, options)
}, { flush: 'pre' })

watch([() => props.loading, () => props.error], ([loading, error]) => {
  if (loading || !pendingFocus) return
  stopRestoringFocus()
  if (!error || !document.hasFocus() || document.activeElement !== document.body) return
  const retry = container.value?.querySelector<HTMLElement>('.mobile-load-error__retry')
  retry?.focus({ preventScroll: true })
  retry?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}, { flush: 'post' })

onBeforeUnmount(stopRestoringFocus)
// #endif
</script>

<template>
  <!-- #ifdef H5 -->
  <div v-if="error || loading || canLoadMore || ((finished || reserveSpace) && count)" ref="container">
  <!-- #endif -->
    <MobileLoadError v-if="error && !loading" inline :message="error" :title="errorTitle" :retry-text="retryText" @retry="$emit('more')" />
    <view v-else-if="loading || canLoadMore || (finished && count)" class="mobile-list-footer">
      <slot v-if="loading" name="loading">
        <MobileLoadingStatus :label="loadingLabel || '正在加载更多…'" />
      </slot>
      <view v-else-if="finished && count" class="mobile-inline-pair mobile-list-footer__summary" role="status">
        <view class="mobile-list-footer__line" aria-hidden="true" />
        <text class="mobile-list-footer__count">{{ summaryText || ((total !== undefined && count < total ? '已加载' : '已加载全部') + ' ' + count + ' 条') }}</text>
        <view class="mobile-list-footer__line" aria-hidden="true" />
      </view>
      <MobileAction v-else variant="link" @click="$emit('more')">{{ moreText || '加载更多' }}</MobileAction>
    </view>
    <view v-else-if="reserveSpace && count" class="mobile-list-footer" aria-hidden="true" />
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

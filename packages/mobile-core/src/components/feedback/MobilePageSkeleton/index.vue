<script setup lang="ts">
import MobileLoadError from '../MobileLoadError/index.vue'
import MobileLoadingStatus from '../MobileLoadingStatus/index.vue'
import MobileSkeleton from '../MobileSkeleton/index.vue'

defineOptions({ options: { styleIsolation: 'shared' } })

withDefaults(
  defineProps<{
    label?: string
    compact?: boolean
    error?: string
  }>(),
  {
    label: '正在加载页面信息…',
    compact: false
  }
)

defineEmits<{
  retry: []
}>()
</script>

<template>
  <view class="page-skeleton" :class="{ 'page-skeleton--compact': compact }">
    <MobileLoadError v-if="error" :message="error" title="页面加载失败" retry-text="重新加载" @retry="$emit('retry')" />
    <template v-else>
      <view class="page-skeleton__status">
        <MobileLoadingStatus :label="label" />
      </view>
      <view class="page-skeleton__card" aria-hidden="true">
        <MobileSkeleton label="" bare>
          <view class="page-skeleton__tiles">
            <view class="page-skeleton__tile" /><view class="page-skeleton__tile page-skeleton__spaced" />
          </view>
        </MobileSkeleton>
      </view>
      <view v-if="!compact" class="page-skeleton__card page-skeleton__card--form" aria-hidden="true">
        <view class="page-skeleton__line page-skeleton__line--short" />
        <view class="page-skeleton__input" />
        <view class="page-skeleton__line page-skeleton__line--medium page-skeleton__line--after-input" />
        <view class="page-skeleton__uploads">
          <view class="page-skeleton__upload" /><view class="page-skeleton__upload page-skeleton__spaced" /><view class="page-skeleton__upload page-skeleton__spaced" />
        </view>
      </view>
    </template>
  </view>
</template>

<style scoped lang="scss">
.page-skeleton {
  padding: 24rpx var(--mobile-skeleton-inline-padding, 26rpx) 56rpx;
}

.page-skeleton__status {
  --mobile-loading-size: 25rpx;
  --mobile-loading-stroke: 4rpx;
  display: flex;
  margin: 4rpx 4rpx 22rpx;
  font-size: max(23rpx, 12px);
}

.page-skeleton__card {
  --mobile-skeleton-card-gap: 0px;
  --mobile-skeleton-line-gap: 14rpx;
  --mobile-skeleton-avatar-size: 66rpx;
  --mobile-skeleton-header-gap: 18rpx;
  --mobile-skeleton-header-margin: 0px;
  --mobile-skeleton-line-height: 22rpx;
  --mobile-skeleton-line-radius: 999rpx;
  --mobile-skeleton-title-width: 58%;
  --mobile-skeleton-short-width: 34%;
  padding: 28rpx;
  background: var(--mobile-workspace-surface, var(--tms-surface));
  border: 1px solid var(--mobile-workspace-line, var(--tms-line-subtle));
  border-radius: var(--mobile-workspace-card-radius, 16px);
}

.page-skeleton__card--form {
  margin-top: 20rpx;
}

.page-skeleton__line,
.page-skeleton__input,
.page-skeleton__tile,
.page-skeleton__upload {
  background: var(--tms-surface-muted);
}

.page-skeleton__line {
  width: 100%;
  height: 22rpx;
  border-radius: 999rpx;
}

.page-skeleton__line--medium {
  width: 58%;
}

.page-skeleton__line--short {
  width: 34%;
}

.page-skeleton__tiles,
.page-skeleton__uploads {
/* #ifdef APP && VUE3-VAPOR */
  display: flex;
  flex-direction: row;
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx;
/* #endif */
  margin-top: 26rpx;
}

.page-skeleton__tile {
  height: 86rpx;
  border-radius: 16rpx;
}

.page-skeleton__line--after-input {
  margin-top: 30rpx;
}

.page-skeleton__input {
  height: 86rpx;
  margin-top: 18rpx;
  border-radius: 16rpx;
}

.page-skeleton__uploads {
/* #ifndef APP && VUE3-VAPOR */
  grid-template-columns: repeat(3, minmax(0, 1fr));
/* #endif */
  margin-top: 18rpx;
}

.page-skeleton__upload {
/* #ifdef APP && VUE3-VAPOR */
  height: 144rpx;
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  aspect-ratio: 1;
/* #endif */
  border-radius: 16rpx;
}

.page-skeleton--compact {
/* #ifdef APP && VUE3-VAPOR */
  padding-top: 12px;
  padding-bottom: 20px;
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  padding-block: 12px 20px;
/* #endif */
}

/* #ifdef APP && VUE3-VAPOR */
.page-skeleton__tile, .page-skeleton__upload { flex: 1; min-width: 0; }
.page-skeleton__spaced { margin-left: 14rpx; }
/* #endif */
</style>

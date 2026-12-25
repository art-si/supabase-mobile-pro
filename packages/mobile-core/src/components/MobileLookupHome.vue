<script setup lang="ts">
import { LookupError, lookupTermLength } from '../lookup-query'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MobileWorkspace from './MobileWorkspace.vue'
import MobileTopBar from './MobileTopBar.vue'
import MobileAction from './MobileAction.vue'
import MobileAppearanceMode from './MobileAppearanceMode.vue'
import MobileBottomSheet from './MobileBottomSheet.vue'
import MobileEmptyState from './MobileEmptyState.vue'
import MobileIcon from './MobileIcon.vue'
import MobileInlineLabel from './MobileInlineLabel.vue'
import MobileListFooter from './MobileListFooter.vue'
import MobileSearch from './MobileSearch.vue'
import MobileStatusTag from './MobileStatusTag.vue'
import type { MobileStatusTone } from '../theme'
import type { Lookup } from '../workspace-lookup'
// #ifdef H5
import { createLookup } from '../workspace-lookup'
// #endif

type Row = Record<string, unknown>
type Source = {
  read: (offset: number, term: string) => Promise<{ rows: Row[]; more: boolean }>
  dispose: () => void
  leave?: () => void
}

const props = defineProps<{ spec: Lookup; reader?: Source; onReturn?: () => void; backLabel?: string; hostClasses?: string[] }>()
function getSource(): Source {
  if (props.reader) return props.reader
  // #ifdef H5
  return createLookup(props.spec)
  // #endif
  // #ifndef H5
  throw new Error('请重新打开移动应用。')
  // #endif
}
const source = getSource()
function leave() {
  if (props.onReturn) props.onReturn()
  else source.leave?.()
}

const query = ref('')
const loading = ref(false)
const refreshing = ref(false)
const error = ref('')
const more = ref(false)
const rows = ref<Row[]>([])
const selected = ref<Row>()
const detailOpen = ref(false)
const menuOpen = ref(false)
const searchLabel = computed(() => '搜索' + props.spec.fields[0].label)
const states = new Map<string, { label: string; tone: MobileStatusTone }>([
  ['enabled', { label: '启用', tone: 'green' }],
  ['disabled', { label: '停用', tone: 'gray' }],
  ['draft', { label: '草稿', tone: 'gray' }],
  ['approved', { label: '已通过', tone: 'green' }],
  ['pending_review', { label: '待审核', tone: 'orange' }],
  ['rejected', { label: '已驳回', tone: 'red' }],
  ['pending', { label: '待处理', tone: 'orange' }],
  ['effective', { label: '已生效', tone: 'green' }],
  ['completed', { label: '已完成', tone: 'green' }],
  ['cancelled', { label: '已取消', tone: 'gray' }],
  ['awaiting_payment', { label: '待付款', tone: 'orange' }],
  ['paid', { label: '已付款', tone: 'green' }],
  ['voided', { label: '已作废', tone: 'gray' }],
  ['closed', { label: '已关闭', tone: 'gray' }],
  ['counting', { label: '盘点中', tone: 'blue' }],
  ['posted', { label: '已过账', tone: 'green' }],
  ['abnormal', { label: '异常', tone: 'red' }],
  ['confirmed', { label: '已确认', tone: 'green' }],
  ['submitted', { label: '已提交', tone: 'blue' }],
  ['expired', { label: '已过期', tone: 'gray' }],
  ['purchasing', { label: '采购中', tone: 'blue' }],
  ['reported', { label: '已报修', tone: 'orange' }],
  ['in_progress', { label: '处理中', tone: 'blue' }],
  ['pending_confirm', { label: '待确认', tone: 'orange' }],
])
function statusTag(row: Row) {
  const status = String(row.status ?? '')
  return states.get(status) ?? { label: display(status), tone: 'gray' as const }
}
function display(value: unknown) {
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value)) {
    const date = new Date(value)
    if (Number.isFinite(date.getTime())) return date.toLocaleString('zh-CN', { hour12: false })
  }
  return value == null || value === '' ? '—' : String(value)
}

let revision = 0
async function load(append = false, refresh = false) {
  if (append && (loading.value || !more.value)) return
  const request = ++revision
  error.value = ''
  loading.value = true
  refreshing.value = refresh
  try {
    const result = await source.read(append ? rows.value.length : 0, query.value.trim())
    if (request !== revision) return
    rows.value = append ? [...rows.value, ...result.rows] : result.rows
    more.value = result.more
  } catch (cause) {
    if (request !== revision) return
    // A failed permission check or expired session must also clear previous records.
    rows.value = []
    more.value = false
    detailOpen.value = false
    selected.value = undefined
    error.value = cause instanceof LookupError ? cause.message : '读取失败，请检查网络后重试。'
  } finally {
    if (request === revision) { loading.value = false; refreshing.value = false }
  }
}
watch(() => query.value.trim(), () => {
  revision++
  rows.value = []
  selected.value = undefined
  detailOpen.value = false
  error.value = ''
  more.value = false
  loading.value = true
  refreshing.value = false
}, { flush: 'sync' })
function showDetails(row: Row) {
  selected.value = row
  detailOpen.value = true
}
function refresh() {
  menuOpen.value = false
  void load(false, true)
}
onMounted(() => { void load() })
onBeforeUnmount(() => { revision++; source.dispose() })
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', 'lookup-page', ...(hostClasses || ['appearance-host', 'appearance-indigo'])]"
    scroll-body-id="lookup-body" protect-weixin-capsule refreshable :refreshing="refreshing"
    :refresh-disabled="loading || menuOpen || detailOpen" @refresh="refresh">
    <template #header>
      <view class="lookup-frame">
        <MobileTopBar :title="spec.list" :eyebrow="spec.title" show-back :back-label="backLabel || '返回工作台'" :back-action="leave"
          show-menu menu-label="列表操作" @menu="menuOpen = true" />
      </view>
    </template>
    <view class="lookup-frame lookup-body">
      <MobileSearch v-if="spec.searchable !== false" v-model="query" live liquid fit-keyboard name="document-number"
        :maxlength="lookupTermLength" :label="searchLabel" :placeholder="searchLabel" @search="load()" />
      <view v-if="rows.length" class="mobile-group lookup-list">
        <MobileAction v-for="(row, index) in rows" :key="String(row.id)" class="lookup-row" block
          :class="{ 'lookup-separated': index > 0 }"
          :aria-label="'查看' + spec.list + '详情，' + display(row[spec.fields[0].key])" @click="showDetails(row)">
          <view class="lookup-summary">
            <text class="lookup-number">{{ display(row[spec.fields[0].key]) }}</text>
            <text class="lookup-secondary">{{ spec.fields[1].label }}　{{ display(row[spec.fields[1].key]) }}</text>
          </view>
          <view class="lookup-accessory">
            <MobileStatusTag :label="statusTag(row).label" :tone="statusTag(row).tone" />
            <MobileIcon class="lookup-chevron" name="chevron" size="14px" tone="muted" />
          </view>
        </MobileAction>
      </view>
      <MobileEmptyState v-if="!rows.length && !loading && !error" :icon="query ? 'search' : 'document'"
        :title="query ? '未找到匹配记录' : '暂无可查看的记录'"
        :action-label="query ? '清除搜索' : undefined" @action="query = ''" />
      <MobileListFooter :loading="loading" :loading-label="rows.length ? '正在更新记录…' : '正在加载记录…'"
        :error="error" :can-load-more="more" :count="rows.length" :finished="!more"
        auto-load :auto-load-key="rows.length" @more="load(!error)" />
    </view>
    <template #overlay>
      <MobileBottomSheet v-model="menuOpen" title="列表操作" close-label="关闭列表操作" compact-title :fit-height="176" material="glass" glass-controls>
        <view class="mobile-action-menu">
          <MobileAction class="mobile-action-menu__row" @click="refresh">
            <MobileInlineLabel icon="refresh" label="刷新列表" label-tone="ink" icon-size="20px" />
          </MobileAction>
          <MobileAppearanceMode v-if="!reader" />
        </view>
      </MobileBottomSheet>
      <MobileBottomSheet v-model="detailOpen" :title="spec.list + '详情'" close-label="关闭详情">
        <view v-if="selected" class="lookup-details">
          <view v-for="(field, index) in spec.fields" :key="field.key" class="lookup-detail"
            :class="{ 'lookup-separated': index > 0 }">
            <text class="lookup-key">{{ field.label }}</text>
            <text class="lookup-value" selectable>{{ display(selected[field.key]) }}</text>
          </view>
          <view class="lookup-detail lookup-separated">
            <text class="lookup-key">状态</text>
            <MobileStatusTag :label="statusTag(selected).label" :tone="statusTag(selected).tone" />
          </view>
        </view>
      </MobileBottomSheet>
    </template>
  </MobileWorkspace>
</template>

<style scoped lang="scss">
.lookup-frame {
  box-sizing: border-box;
  width: 100%;
  max-width: var(--mobile-workspace-max-width, 560px);
  margin: 0 auto;
}
.lookup-body {
  display: flex;
  flex-direction: column;
  gap: var(--mobile-space-3, 12px);
  padding: 8px var(--mobile-workspace-inset, 16px) calc(24px + var(--mobile-safe-bottom, 0px));
}
.lookup-list { overflow: hidden; }
.lookup-row.mobile-action {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-direction: row;
  width: 100%;
  min-height: 68px;
  margin: 0;
  padding: 12px 16px;
  border-radius: 0;
  background: var(--mobile-workspace-surface);
  text-align: left;
}
.lookup-separated { border-top: 1px solid var(--mobile-workspace-line); }
.lookup-summary { flex: 1; min-width: 0; }
.lookup-number, .lookup-secondary { display: block; text-align: left; overflow-wrap: anywhere; }
.lookup-number, .lookup-value { color: var(--mobile-workspace-ink); font-size: var(--mobile-type-body, 16px); line-height: 1.45; }
.lookup-number { font-weight: 650; }
.lookup-secondary, .lookup-key { color: var(--mobile-workspace-muted); font-size: var(--mobile-type-label, 14px); line-height: 1.45; }
.lookup-secondary { margin-top: 4px; }
.lookup-accessory { display: flex; flex-direction: row; align-items: center; flex-shrink: 0; margin-left: 10px; }
.lookup-chevron { margin-left: 6px; }
.lookup-details { padding: 0 var(--mobile-workspace-inset, 16px) 12px; }
.lookup-detail { display: flex; flex-direction: row; justify-content: space-between; padding: 14px 0; }
/* #ifdef APP && VUE3-VAPOR */
.lookup-accessory { max-width: 280rpx; }
.lookup-detail { align-items: center; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.lookup-accessory { max-width: 45%; }
.lookup-detail { align-items: baseline; }
/* #endif */
.lookup-key { flex-shrink: 0; margin-right: 14px; }
.lookup-value { min-width: 0; text-align: right; overflow-wrap: anywhere; }
/* #ifdef H5 */
.lookup-body :deep(.mobile-search__entry) { min-width: 0; flex: 1; }
.lookup-body :deep(.mobile-search__field), .lookup-body :deep(.uni-input-input) { min-width: 0; background: transparent !important; color: var(--mobile-workspace-ink); }
/* #endif */
</style>

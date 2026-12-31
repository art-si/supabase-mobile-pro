<script setup lang="ts">
import { LookupError, LookupAccessDenied, lookupTermLength, type LookupAction, type LookupPage } from '../../../api/directory/lookup-query'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mergePageRows } from '../../../utils/data/collections/list-rows'
import MobileWorkspace from '../../layouts/MobileWorkspace/index.vue'
import { showMobileNotice } from '../../../composables/overlays/mobile-notice'
import MobileTopBar from '../../navigation/MobileTopBar/index.vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileAppearanceMode from '../../appearance/MobileAppearanceMode/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import { detailSheetOpening } from '../../../utils/forms/detail-sheet'
import MobileField from '../../forms/MobileField/index.vue'
import MobileGlassCard from '../../glass/surfaces/MobileGlassCard/index.vue'
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileGlassMenu from '../../glass/controls/MobileGlassMenu/index.vue'
import MobileListFooter from '../../feedback/MobileListFooter/index.vue'
import MobileSearch from '../../navigation/MobileSearch/index.vue'
import MobileStatusTag from '../../feedback/MobileStatusTag/index.vue'
import type { MobileStatusTone } from '../../../stores/appearance/theme'
import type { Lookup } from '../../../api/directory/workspace-lookup'
// #ifdef H5
import { createLookup } from '../../../api/directory/workspace-lookup'
// #endif

type Row = Record<string, unknown>
type Source = {
  read: (offset: number, term: string) => Promise<LookupPage>
  execute?: (row: Row, action: string, note: string) => Promise<void>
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
const cursor = ref(0)
const listVersion = ref(0)
const rows = ref<Row[]>([])
const selected = ref<Row>()
const detailOpen = ref(false)
const allowed = ref<string[]>([])
const pending = ref<LookupAction>()
const note = ref('')
const keyboard = ref(0)
const summary = computed(() => {
  const counts = new Map<string, number>()
  for (const row of rows.value) {
    const label = statusTag(row).label
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  return [...counts].map(([name, count]) => name + ' ' + count).join('　')
})
const ranges = computed(() => {
  const dates = props.spec.timeline
  if (!dates) return []
  const spans = rows.value.map(row => ({
    from: Date.parse(String(row[dates.start])),
    to: Date.parse(String(row[dates.end]))
  }))
  const valid = spans.filter(s => s.from <= s.to)
  if (!valid.length) return []
  const min = Math.min(...valid.map(s => s.from))
  const max = Math.max(...valid.map(s => s.to))
  const day = 86400000
  return spans.map(({ from, to }) => from <= to ? {
    marginLeft: 100 * (from - min) / (max - min + day) + '%',
    width: 100 * (to - from + day) / (max - min + day) + '%'
  } : null)
})
const confirming = ref(false)
const saving = ref(false)
const actionError = ref('')
const actions = computed(() => {
  const row = selected.value
  if (!row || typeof row.id !== 'string' || !source.execute) return []
  return (props.spec.actions || []).filter(action => {
    // #ifndef H5 || APP-HARMONY
    if (action.nextStatus) return false
    // #endif
    return allowed.value.includes(action.permission) && action.statuses.includes(String(row.status))
  })
})
const inputAction = computed(() => actions.value.find(action => action.input)?.input)
const detailFields = computed(() => props.spec.fields.filter(field =>
  !inputAction.value || field.key !== inputAction.value.key || selected.value?.[field.key]))
const detailOpening = computed(() => detailSheetOpening(
  detailFields.value.map(field => display(selected.value?.[field.key])),
  actions.value.length + (selected.value?.status ? 1 : 0) + (inputAction.value ? 4 : 0),
))
function review(action: LookupAction) {
  if (saving.value || confirming.value) return
  if (action.input && !note.value.trim()) {
    actionError.value = '请填写' + action.input.label
    return
  }
  pending.value = action
  actionError.value = ''
  confirming.value = true
}
async function save() {
  const row = selected.value
  const action = pending.value
  if (saving.value || !row || !action || !source.execute) return
  saving.value = true
  const request = revision
  try {
    await source.execute(row, action.label, note.value)
    if (request !== revision) return
    detailOpen.value = false
    showMobileNotice({ title: action.label + '成功', kind: 'success' })
    await load()
  } catch (cause) {
    if (request !== revision) return
    allowed.value = []
    if (cause instanceof LookupAccessDenied) {
      rows.value = []
      selected.value = undefined
      detailOpen.value = false
      more.value = false
      error.value = cause.message
      return
    }
    actionError.value = cause instanceof LookupError ? cause.message : '未能确认操作结果，请刷新列表核对后再试。'
  } finally {
    saving.value = false
    confirming.value = false
  }
}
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
  if (typeof row.statusLabel === 'string' && row.statusLabel) {
    const tag = row.statusTagType
    const tone: MobileStatusTone = tag === 'success' ? 'green' : tag === 'warning' ? 'orange'
      : tag === 'danger' ? 'red' : tag === 'primary' ? 'blue' : 'gray'
    return { label: row.statusLabel, tone }
  }
  const status = String(row.status ?? '')
  const label = props.spec.statusLabels?.[status]
  const state = states.get(status)
  return { label: label || state?.label || display(status), tone: state?.tone || 'gray' as const }
}
function display(value: unknown) {
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value)) {
    const date = new Date(value)
    if (Number.isFinite(date.getTime())) return date.toLocaleString('zh-CN', { hour12: false })
  }
  return value == null || value === '' ? '—' : String(value)
}

function identifierClass(value: unknown) {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  // Keep natural tracking for names, translated values and CJK titles.
  if (typeof value === 'string' && /^[A-Za-z0-9]+(?:[-_/][A-Za-z0-9]+)+$/.test(value) && /\d/.test(value)) {
    return 'lookup-number--identifier'
  }
  // #endif
  return ''
}

let revision = 0
async function load(append = false, refresh = false) {
  if (append && (loading.value || !more.value)) return
  const request = ++revision
  if (!append) listVersion.value++
  error.value = ''
  loading.value = true
  refreshing.value = refresh
  try {
    const from = append ? cursor.value : 0
    const result = await source.read(from, query.value.trim())
    if (request !== revision) return
    rows.value = mergePageRows(append ? rows.value : [], result.rows, row => row.id)
    cursor.value = from + result.rows.length
    more.value = result.more && result.rows.length > 0
    allowed.value = result.allowed || []
  } catch (cause) {
    if (request !== revision) return
    // A failed permission check or expired session must also clear previous records.
    if (!append || cause instanceof LookupAccessDenied) {
      rows.value = []; more.value = false; cursor.value = 0; allowed.value = []
    }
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
  actionError.value = ''
  note.value = ''
  keyboard.value = 0
  selected.value = row
  detailOpen.value = true
}
function refresh() {
  menuOpen.value = false
  detailOpen.value = false
  void load(false, true)
}
onMounted(() => { void load() })
onBeforeUnmount(() => { revision++; source.dispose() })
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', 'lookup-page', ...(hostClasses || ['appearance-host', 'appearance-indigo'])]"
    scroll-body-id="lookup-body" protect-weixin-capsule refreshable :refreshing="refreshing"
    :refresh-disabled="refreshing || menuOpen || detailOpen" @refresh="refresh" @more="!error && !menuOpen && !detailOpen && load(true)">
    <template #header>
      <view class="lookup-frame">
        <MobileTopBar :title="spec.list" :eyebrow="spec.title" show-back :back-label="backLabel || '返回工作台'" :back-action="leave"
          show-menu menu-label="列表操作" @menu="menuOpen = true" />
      </view>
    </template>
    <view class="lookup-frame lookup-body">
      <!-- Harmony's search lens offsets its own shadow with a negative margin. -->
      <view v-if="spec.searchable !== false" class="lookup-search">
        <MobileSearch v-model="query" live liquid fit-keyboard name="document-number"
          :maxlength="lookupTermLength" :label="searchLabel" :placeholder="searchLabel" @search="load()" />
      </view>
      <MobileGlassCard v-if="spec.summary && rows.length" class="lookup-block" framed>
        <text class="lookup-number">已加载 {{ rows.length }} 条</text>
        <text class="lookup-secondary">{{ summary }}</text>
      </MobileGlassCard>
      <MobileGlassCard v-if="rows.length" class="lookup-block lookup-results" grouped>
        <MobileAction v-for="(row, index) in rows" :key="String(row.id)" class="lookup-row" block
          :class="{ 'lookup-separated': index > 0 }"
          :aria-label="'查看' + spec.list + '详情，' + display(row[spec.fields[0].key])" @click="showDetails(row)">
          <view class="lookup-summary">
            <text class="lookup-number" :class="identifierClass(row[spec.fields[0].key])">{{ display(row[spec.fields[0].key]) }}</text>
            <text class="lookup-secondary">{{ spec.fields[1].label }}　{{ display(row[spec.fields[1].key]) }}</text>
            <view v-if="spec.timeline && ranges[index]" class="lookup-schedule">
              <text class="lookup-secondary">{{ display(row[spec.timeline.start]) }} 至 {{ display(row[spec.timeline.end]) }}</text>
              <view class="lookup-track"><view class="lookup-span" :style="ranges[index]" /></view>
            </view>
          </view>
          <view class="lookup-accessory">
            <MobileStatusTag v-if="row.status" :label="statusTag(row).label" :tone="statusTag(row).tone" />
            <MobileIcon class="lookup-chevron" name="chevron" size="14px" tone="disclosure" />
          </view>
        </MobileAction>
      </MobileGlassCard>
      <MobileEmptyState v-if="!rows.length && !loading && !error" :icon="query ? 'search' : 'document'"
        :title="query ? '未找到匹配记录' : '暂无可查看的记录'"
        :action-label="query ? '清除搜索' : undefined" @action="query = ''" />
      <MobileListFooter :loading="loading" :loading-label="rows.length ? '正在更新记录…' : '正在加载记录…'"
        :error="error" :can-load-more="more" :count="rows.length" :finished="!more"
        :auto-load="!menuOpen && !detailOpen" :auto-load-key="listVersion + ':' + cursor" @more="load(more)" />
    </view>
    <template #overlay>
      <MobileGlassMenu v-model="menuOpen" mode="sheet" trigger-id="lookup-menu" label="列表操作"
        :items="[{ id:'refresh', label:'刷新列表', icon:'refresh' }]" @select="refresh">
        <MobileAppearanceMode v-if="!reader" />
      </MobileGlassMenu>
      <MobileBottomSheet v-model="detailOpen" :busy="saving" :keyboard-height="keyboard" :initial-snap="detailOpening"
        material="glass" glass-controls :title="spec.list + '详情'" close-label="关闭详情">
        <view v-if="selected" class="lookup-details">
          <view v-for="(field, index) in detailFields" :key="field.key" class="lookup-detail"
            :class="{ 'lookup-separated': index > 0 }">
            <text class="lookup-key">{{ field.label }}</text>
            <text class="lookup-value" :class="{ 'lookup-lines': !!field.columns }" selectable>{{ display(selected[field.key]) }}</text>
          </view>
          <view v-if="selected.status" class="lookup-detail lookup-separated">
            <text class="lookup-key">状态</text>
            <MobileStatusTag :label="statusTag(selected).label" :tone="statusTag(selected).tone" />
          </view>
          <MobileField v-if="inputAction" v-model="note" :label="inputAction.label" :placeholder="'请输入' + inputAction.label"
            field="action-note" :maxlength="300" multiline :multiline-rows="3" :adjust-position="false"
            @keyboard="keyboard = $event" @update:model-value="actionError = ''" />
          <text v-if="actionError" role="alert" class="lookup-error">{{ actionError }}</text>
          <MobileAction v-if="actionError && !actions.length" block variant="link" @click="refresh">刷新列表</MobileAction>
          <MobileAction v-for="(action, index) in actions" :key="action.label" class="lookup-action"
            :aria-label="action.label" :variant="index ? 'link' : 'plain'" :tone="index === 0 ? 'primary' : undefined" block :disabled="saving"
            @click="review(action)">{{ action.label }}</MobileAction>
        </view>
        <template #overlay>
          <MobileConfirmDialog v-model="confirming" :title="pending?.label || '确认操作'" :confirm-text="pending?.label"
            :message="pending && selected ? display(selected[spec.fields[0].key]) + '　' + pending.confirm : ''"
            :busy="saving" keep-open-on-confirm :destructive="false" @confirm="save" />
        </template>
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
  /* #ifndef APP-HARMONY */
  gap: var(--mobile-space-3, 12px);
  /* #endif */
  padding: 8px var(--mobile-workspace-inset, 16px) calc(24px + var(--mobile-safe-bottom, 0px));
}
/* #ifdef APP-HARMONY */
// Vapor omits flex gaps. Keep the spacing with each optional block.
.lookup-search { padding-bottom: var(--mobile-space-3, 12px); overflow: visible; }
.lookup-block { margin-bottom: var(--mobile-space-3, 12px); }
// The native glass rim is an overlay. Reserve the web card's border inset.
.lookup-results { padding: 1px; }
/* #endif */
.lookup-track { height: 5px; margin-top: 6px; border-radius: 3px; background: var(--mobile-workspace-line); }
.lookup-span { height: 5px; min-width: 2px; border-radius: 3px; background: var(--mobile-workspace-accent); }
.lookup-row.mobile-action {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-direction: row;
  width: 100%;
  /* #ifndef APP-HARMONY */
  min-height: 68px;
  /* #endif */
  /* #ifdef APP-HARMONY */
  // Native minima exclude the 12px padding on both sides of the text.
  min-height: 44px;
  /* #endif */
  margin: 0;
  padding: 12px 16px;
  border-radius: 0;
  background: transparent;
  text-align: left;
}
.lookup-separated { border-top: 1px solid var(--mobile-workspace-line); }
.lookup-summary { flex: 1; min-width: 0; }
.lookup-number, .lookup-secondary { display: block; text-align: left; overflow-wrap: anywhere; }
.lookup-number, .lookup-value { color: var(--mobile-workspace-ink); font-size: var(--mobile-type-body, 16px); line-height: 1.45; }
.lookup-number { font-weight: 650; }
/* #ifdef APP-HARMONY && VUE3-VAPOR */
/* The native Latin face advances further than H5 at the same cap height. */
.lookup-number--identifier { font-weight: 600; letter-spacing: -0.4px; }
/* #endif */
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
.lookup-action { margin-top: 10px; }
.lookup-error { display: block; padding: 12px 0; color: var(--mobile-workspace-ink); }
.lookup-value { white-space: pre-wrap; min-width: 0; text-align: right; overflow-wrap: anywhere; }
.lookup-value.lookup-lines { flex: 1; text-align: left; line-height: 1.65; }
</style>

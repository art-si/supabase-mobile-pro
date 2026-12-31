<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileEmptyState from '../../feedback/MobileEmptyState/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileSearch from '../../navigation/MobileSearch/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

// Consumers own normalization, the allowed icon set, and optional local atlas rendering (#icon="{ id }").
type IconOption = string | { id: string; name?: string; keywords?: string }

const props = withDefaults(defineProps<{
  field?: string
  label?: string
  placeholder?: string
  options: readonly IconOption[]
  pageSize?: number
  waitForIcon?: boolean
  disabled?: boolean
  clearable?: boolean
}>(), { label:'图标', placeholder:'请选择图标' })
const value = defineModel<string>({ default:'' })
const emit = defineEmits<{ select:[id:string]; clear:[] }>()
const uid = getCurrentInstance()?.uid
const triggerId = computed(() => props.field || 'mobile-icon-picker-' + uid)
const dialogId = computed(() => triggerId.value + '-dialog')
const bodyId = computed(() => triggerId.value + '-grid-body')
const open = ref(false)
const query = ref('')
const keyboard = ref(0)
const page = ref(1)
const columns = 5
const adaptiveSize = ref(45)
const size = computed(() => typeof props.pageSize === 'number' && Number.isSafeInteger(props.pageSize) && props.pageSize > 0 ? props.pageSize : adaptiveSize.value)
function fitRows(height:number, rowHeight = 52, padding = 24) {
  if (!Number.isFinite(height) || height <= 0 || rowHeight <= 0) return
  adaptiveSize.value = columns * Math.max(1, Math.min(14, Math.floor((height - padding) / rowHeight)))
}
function estimateRows() {
  const height = Number(uni.getWindowInfo().windowHeight)
  fitRows(Math.min(height * 0.9, 800) - 164)
}

// #ifdef H5
let layoutObserver:ResizeObserver | undefined
let layoutFrame = 0
function stopLayout() {
  layoutObserver?.disconnect()
  layoutObserver = undefined
  if (layoutFrame) cancelAnimationFrame(layoutFrame)
  layoutFrame = 0
}
function measureOnOpen(attempts = 24) {
  if (!open.value || props.pageSize) return
  const body = document.getElementById(bodyId.value)
  if (!body || body.clientHeight <= 0) {
    if (attempts > 0) layoutFrame = requestAnimationFrame(() => measureOnOpen(attempts - 1))
    return
  }
  layoutFrame = 0
  const measure = () => {
    // Keep the full catalogue geometry stable while a search is in progress.
    if (!open.value || query.value.trim()) return
    const firstCell = body.querySelector('.mobile-icon-picker__cell')
    const grid = body.querySelector('.mobile-icon-picker__grid')
    const css = grid ? getComputedStyle(grid) : undefined
    const padding = css ? (parseFloat(css.paddingTop) || 0) + (parseFloat(css.paddingBottom) || 0) : 24
    fitRows(body.clientHeight, firstCell?.getBoundingClientRect().height || 52, padding)
  }
  measure()
  if (typeof ResizeObserver !== 'undefined') {
    layoutObserver = new ResizeObserver(measure)
    layoutObserver.observe(body)
  }
}
onBeforeUnmount(stopLayout)
// #endif
const clearable = computed(() => props.clearable && Boolean(value.value))

const catalogue = computed(() => {
  const seen = new Set<string>()
  return props.options.flatMap(option => {
    const item = typeof option === 'string' ? { id:option } : option
    const id = item.id.trim()
    if (!id || seen.has(id)) return []
    seen.add(id)
    const name = item.name?.trim() || id
    return [{ id, name, search:[id, item.name, item.keywords].join(' ').toLowerCase() }]
  })
})
const current = computed(() => catalogue.value.find(item => item.id === value.value))
const results = computed(() => {
  const terms = query.value.trim().toLowerCase().split(/\s+/)
  return terms[0] ? catalogue.value.filter(item => terms.every(key => item.search.includes(key))) : catalogue.value
})
const pages = computed(() => Math.max(1, Math.ceil(results.value.length / size.value)))
const displayed = computed(() => results.value.slice((page.value - 1) * size.value, page.value * size.value))
// Resource-backed icons can opt in to selection only after the tile has painted.
const readyIcons = ref(new Set<string>())
const trackAvailability = computed(() => {
  // Mini-program slot properties are serialized and cannot carry callbacks.
  // #ifdef MP-WEIXIN
  return false
  // #endif
  // #ifndef MP-WEIXIN
  return Boolean(props.waitForIcon)
  // #endif
})
function reportIcon(id:string, ready:boolean) {
  if (ready) readyIcons.value.add(id)
  else readyIcons.value.delete(id)
}
function waiting(id:string) { return trackAvailability.value && !readyIcons.value.has(id) }

function show() {
  if (props.disabled || open.value) return
  query.value = ''
  keyboard.value = 0
  estimateRows()
  const index = current.value ? catalogue.value.indexOf(current.value) : 0
  page.value = Math.floor(index / size.value) + 1
  open.value = true
}
function choose(id:string) {
  if (props.disabled || (id ? !open.value || waiting(id) || !displayed.value.some(item => item.id === id) : !clearable.value)) return
  value.value = id
  emit('select', id)
  if (!id) {
    emit('clear')
    // #ifdef H5
    void nextTick(() => document.getElementById(triggerId.value)?.focus({ preventScroll:true }))
    // #endif
  }
  open.value = false
}
watch(open, visible => {
  if (!visible) query.value = ''
  // #ifdef H5
  stopLayout()
  if (visible) measureOnOpen()
  // #endif
}, { flush:'post' })
watch(size, (next, previous) => {
  if (!open.value) return
  const anchor = current.value && page.value === Math.floor(catalogue.value.indexOf(current.value) / previous) + 1 && !query.value
    ? catalogue.value.indexOf(current.value) : (page.value - 1) * previous
  page.value = Math.floor(anchor / next) + 1
}, { flush:'sync' })
watch(query, () => { page.value = 1 }, { flush:'sync' })
watch(pages, total => { if (page.value > total) page.value = total })
watch(() => props.disabled, disabled => { if (disabled) open.value = false })
</script>

<template>
  <view class="mobile-icon-picker">
    <view class="mobile-icon-picker__field">
      <MobileAction :id="triggerId" class="mobile-icon-picker__trigger" variant="row" data-mobile-popup="select" :disabled="disabled"
        :aria-label="label" :aria-description="current?.name || value || placeholder" aria-haspopup="dialog"
        :aria-expanded="open" :aria-controls="open ? dialogId : undefined" @click="show">
        <view v-if="value" class="mobile-icon-picker__preview" aria-hidden="true">
          <slot name="icon" :id="value" :report="undefined"><MobileIcon :name="value" size="var(--mobile-space-5)" tone="accent" /></slot>
        </view>
        <text class="mobile-icon-picker__name" :class="{ 'mobile-icon-picker__name--empty': !value }">{{ current?.name || value || placeholder }}</text>
        <MobileIcon v-if="!clearable" name="chevron" tone="muted" size="var(--mobile-space-4)" aria-hidden="true" />
      </MobileAction>
      <MobileAction v-if="clearable" variant="icon" class="mobile-icon-picker__clear" :aria-label="'清除' + label" :disabled="disabled" @click="choose('')">
        <MobileIcon name="close" tone="muted" size="var(--mobile-space-4)" aria-hidden="true" />
      </MobileAction>
    </view>

    <MobileBottomSheet picker v-model="open" :trigger-id="triggerId" :dialog-id="dialogId" title="选择图标" close-label="关闭图标选择"
      :body-id="bodyId" :keyboard-height="keyboard" :z-index="180" root-portal compact-title glass-controls tall>
      <template #toolbar>
        <MobileSearch v-if="open" v-model="query" :name="triggerId + '-search'" label="搜索图标名称" placeholder="搜索图标名称"
          live liquid fit-keyboard @keyboard="keyboard = $event" />
      </template>
      <view v-if="displayed.length" class="mobile-icon-picker__grid" role="group" aria-label="可选图标">
        <view v-for="item in displayed" :key="item.id" class="mobile-icon-picker__cell">
          <MobileAction variant="icon" class="mobile-icon-picker__option" :class="{ 'mobile-icon-picker__option--selected': item.id === value }"
            :disabled="waiting(item.id)"
            :aria-label="'选择图标 ' + item.id" :aria-pressed="item.id === value" :title="item.name" @click="choose(item.id)">
            <slot name="icon" :id="item.id" :report="trackAvailability ? reportIcon : undefined"><MobileIcon :name="item.id" size="var(--mobile-space-6)" /></slot>
            <view v-if="item.id === value" class="mobile-icon-picker__check" aria-hidden="true">
              <MobileIcon name="check" tone="accent" size="var(--mobile-space-3)" />
            </view>
          </MobileAction>
        </view>
      </view>
      <MobileEmptyState v-else icon="search" density="compact" :title="query.trim() ? '没有匹配的图标' : '暂无可选图标'" />
      <template v-if="results.length" #footer>
        <view class="mobile-icon-picker__pager">
          <MobileAction v-if="pages > 1" class="mobile-icon-picker__step" variant="link" :disabled="page <= 1" @click="page--">上一页</MobileAction>
          <text class="mobile-icon-picker__count" role="status" aria-live="polite">{{ pages > 1 ? page + ' / ' + pages + ' · ' : '' }}共 {{ results.length }} 个</text>
          <MobileAction v-if="pages > 1" class="mobile-icon-picker__step" variant="link" :disabled="page >= pages" @click="page++">下一页</MobileAction>
        </view>
      </template>
    </MobileBottomSheet>
  </view>
</template>

<style scoped lang="scss">
.mobile-icon-picker__field, .mobile-icon-picker__trigger, .mobile-icon-picker__pager,
.mobile-icon-picker__grid, .mobile-icon-picker__option, .mobile-icon-picker__preview {
  display: flex;
  flex-direction: row;
  align-items: center;
  min-width: 0;
}
.mobile-icon-picker__field {
  min-height: var(--mobile-touch-min);
  border: var(--mobile-hairline) solid var(--mobile-field-line, var(--mobile-workspace-line));
  border-radius: var(--tms-control-radius, var(--mobile-control-radius));
  background-color: var(--mobile-field-background, var(--mobile-workspace-surface));
}
.mobile-icon-picker__trigger.mobile-action {
  flex: 1;
  min-height: var(--mobile-touch-min);
  gap: var(--mobile-space-2);
  padding: 0 var(--mobile-space-3);
  text-align: left;
}
.mobile-icon-picker__name {
  flex: 1;
  min-width: 0;
  color: var(--mobile-workspace-ink);
  font-size: var(--mobile-type-body);
  line-height: 1.4;
  /* #ifndef APP && VUE3-VAPOR */
  overflow-wrap: anywhere;
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  text-overflow: ellipsis;
  /* #endif */
}
.mobile-icon-picker__name--empty { color: var(--mobile-workspace-muted); }
.mobile-icon-picker__grid { flex-wrap: wrap; padding: var(--mobile-space-3); }
.mobile-icon-picker__cell { width: 20%; padding: var(--mobile-space-1); box-sizing: border-box; }
.mobile-icon-picker__option.mobile-action {
  position: relative;
  justify-content: center;
  width: 100%;
  min-width: var(--mobile-touch-min);
  min-height: var(--mobile-touch-min);
  color: var(--mobile-workspace-ink);
  border-radius: var(--mobile-control-radius);
  background-color: var(--mobile-workspace-surface);
}
.mobile-icon-picker__option.mobile-icon-picker__option--selected {
  background-color: var(--mobile-workspace-canvas);
  border: var(--mobile-hairline) solid var(--mobile-workspace-accent);
  color: var(--mobile-workspace-accent);
}
.mobile-icon-picker__check { position:absolute; right:var(--mobile-space-1); bottom:var(--mobile-space-1); }
.mobile-icon-picker__pager { justify-content: space-between; width: 100%; }
.mobile-icon-picker__step.mobile-action--disabled {
  background-color: transparent;
  color: var(--mobile-workspace-muted);
}
.mobile-icon-picker__count { flex:1; color:var(--mobile-workspace-muted); font-size:var(--mobile-type-label); text-align:center; }
</style>

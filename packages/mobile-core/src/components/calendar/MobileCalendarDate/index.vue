<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileTimeWheel from '../MobileTimeWheel/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import { calendarBounds, calendarCursor, isIsoCalendarDate, localIsoCalendarDate } from '../../../utils/data/calendar/iso-calendar-date'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import MobileSegmented from '../../navigation/MobileSegmented/index.vue'
import MobileGlassDateReel from '../../glass/controls/MobileGlassDateReel/index.vue'
// #ifdef APP && VUE3-VAPOR
import MobileControlRow from '../../forms/MobileControlRow/index.vue'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
const nativeCalendarStyle = computed(() => {
  const width = Number.parseFloat(nativeInsets.value['--mobile-window-width']) || uni.getWindowInfo().windowWidth
  const inset = Math.min(16, Math.max(4, (width - 308) / 2))
  return {
    paddingLeft: Math.max(inset, Number.parseFloat(nativeInsets.value['--mobile-safe-left']) || 0) + 'px',
    paddingRight: Math.max(inset, Number.parseFloat(nativeInsets.value['--mobile-safe-right']) || 0) + 'px'
  }
})
// #endif
import { activateActionKey, preventActionKey } from '../../../utils/forms/action-keyboard'
import { elementOf, type ElementTarget } from '../../../composables/forms/form-focus'
import { CALENDAR_WEEKDAYS, monthDayNumbers } from '../../../utils/data/calendar/month-calendar'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = defineProps<{ modelValue: number; title: string; requireVisibleDate?: boolean; triggerId?: string; disableFuture?: boolean; showTime?: boolean; min?:string; max?:string }>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const visible = defineModel<boolean>('visible', { required: true })

// Keep the same stop across month changes, including a six-week month.
// 296px covers grip, title, period controls, weekdays, padding and actions.
const calendarHeight = computed(() => 296 + 6 * 44 + (hasReel.value ? 52 : 0))

type CalendarPanel = 'day' | 'month' | 'year'
const panel = ref<CalendarPanel>('day')
const yearPage = ref(0)
const monthChoices = Array.from({length:12}, (_, index) => index + 1)
const yearChoices = computed(() => monthChoices.map(value => yearPage.value + value - 1))
const chooser = ref<ElementTarget>()
const boundsValid = ref(true)
const grid = ref<ElementTarget>()
const selected = ref(0)
const cursor = ref(0)
const today = ref(0)
const minDate = ref(0)
const maxDate = ref(0)
const time = ref([0, 0])
const glass = useControlGlass()
const inlineActions = inject('mobile-inline-actions', false)
const toolMaterial = inlineActions ? undefined : 'clear'
const dateModes = [{ value:'calendar', label:'日历' }, { value:'reel', label:'滚轮' }]
const dateMode = ref('calendar')
const reelDay = ref('')
const startYear = computed(() => new Date(minDate.value).getFullYear())
const endYear = computed(() => new Date(maxDate.value).getFullYear())
// Avoid materializing thousands of picker rows for open-ended dates (e.g. 9999).
const hasReel = computed(() => glass.value && boundsValid.value && endYear.value - startYear.value <= 300)
const useReel = computed(() => hasReel.value && dateMode.value === 'reel')
const reelError = computed(() => {
  if (!useReel.value) return ''
  if (!isIsoCalendarDate(reelDay.value)) return '请选择完整日期'
  if (reelDay.value < localIsoCalendarDate(minDate.value)) return '不能早于 ' + formatDate(minDate.value)
  if (reelDay.value > localIsoCalendarDate(maxDate.value)) return '不能晚于 ' + formatDate(maxDate.value)
  return ''
})
watch(useReel, enabled => {
  panel.value = 'day'
  if (enabled) reelDay.value = localIsoCalendarDate(selected.value)
})
watch(reelDay, value => {
  if (!useReel.value || reelError.value) return
  const [y,m,d] = value.split('-').map(Number)
  pick(new Date(y,m-1,d).getTime())
})

function midnight(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function formatDate(value: number) {
  const day = new Date(value)
  return `${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日`
}

watch(visible, (open) => {
  if (!open) return
  dateMode.value = 'calendar'
  const now = new Date()
  today.value = midnight(now)
  const initial = new Date(props.modelValue)
  const saved = Number.isFinite(initial.getTime()) ? localIsoCalendarDate(initial.getTime()) : ''
  const bounds = calendarBounds(props.min, props.max, props.disableFuture, now, saved)
  boundsValid.value = bounds.min <= bounds.max
  minDate.value = midnight(new Date(calendarCursor(bounds.min) ?? today.value))
  maxDate.value = midnight(new Date(calendarCursor(bounds.max) ?? today.value))
  if (!boundsValid.value) minDate.value = maxDate.value = today.value
  panel.value = 'day'
  const value = midnight(initial)
  const initialTime = Number.isFinite(initial.getTime()) ? initial : now
  time.value = [initialTime.getHours(), initialTime.getMinutes()]
  selected.value = cursor.value = Number.isFinite(value) ? clampDay(value) : today.value
}, { immediate: true, flush: 'sync' })

function clampDay(value: number) {
  return Math.max(minDate.value, Math.min(maxDate.value, value))
}

const cursorDate = computed(() => new Date(cursor.value))
const year = computed(() => cursorDate.value.getFullYear())
const month = computed(() => cursorDate.value.getMonth())
const period = computed(() => `${year.value}年${month.value + 1}月`)
const days = computed(() => monthDayNumbers(year.value, month.value).map((number, index) => {
  if (!number) return { key: `blank-${index}` }
  const value = new Date(year.value, month.value, number).getTime()
  return { key: value, value, label: formatDate(value), number, disabled: !boundsValid.value || value < minDate.value || value > maxDate.value }
}))

function canShowMonth(targetYear:number, targetMonth:number) {
  const start = new Date(targetYear, targetMonth, 1).getTime()
  const end = new Date(targetYear, targetMonth + 1, 0).getTime()
  return boundsValid.value && end >= minDate.value && start <= maxDate.value
}
function canChooseYear(targetYear:number) {
  return boundsValid.value && new Date(targetYear, 11, 31).getTime() >= minDate.value &&
    new Date(targetYear, 0, 1).getTime() <= maxDate.value
}
function canChangeMonth(delta: number) {
  return canShowMonth(year.value, month.value + delta)
}
function stepLabel(direction:number) {
  const prefix = direction < 0 ? '上' : '下'
  return prefix + (panel.value === 'year' ? '一组年份' : panel.value === 'month' ? '一年' : '个月')
}
function canStep(direction:number) {
  if (panel.value === 'year') return yearChoices.value.some(value => canChooseYear(value + direction * 12))
  if (panel.value === 'month') return canChooseYear(year.value + direction)
  return canChangeMonth(direction)
}
function moveTo(targetYear:number, targetMonth:number) {
  const last = new Date(targetYear, targetMonth + 1, 0).getDate()
  cursor.value = clampDay(new Date(targetYear, targetMonth, Math.min(cursorDate.value.getDate(), last)).getTime())
}
async function focusChoice() {
  // #ifdef H5
  await nextTick()
  const group = elementOf(chooser.value)
  const option = group?.querySelector<HTMLElement>('.mobile-calendar__choice[aria-pressed="true"]:not([aria-disabled="true"])')
    || group?.querySelector<HTMLElement>('.mobile-calendar__choice:not([aria-disabled="true"])')
  option?.focus()
  // #endif
}
function togglePanel(next:'year'|'month') {
  panel.value = panel.value === next ? 'day' : next
  if (panel.value === 'year') yearPage.value = Math.floor(year.value / 12) * 12
  if (panel.value === 'day') void focusCursor()
  else void focusChoice()
}
function choosePeriod(option:number) {
  if (panel.value === 'year' && canChooseYear(option)) {
    moveTo(option, month.value)
    panel.value = 'month'
    void focusChoice()
  } else if (panel.value === 'month' && canShowMonth(year.value, option - 1)) {
    moveTo(year.value, option - 1)
    panel.value = 'day'
    void focusCursor()
  }
}
function stepPeriod(direction:number) {
  if (!canStep(direction)) return
  if (panel.value === 'year') yearPage.value += direction * 12
  else if (panel.value === 'month') moveTo(year.value + direction, month.value)
  else changeMonth(direction)
}

function changeMonth(delta: number) {
  if (!canChangeMonth(delta)) return false
  const last = new Date(year.value, month.value + delta + 1, 0).getDate()
  cursor.value = clampDay(new Date(year.value, month.value + delta, Math.min(cursorDate.value.getDate(), last)).getTime())
  return true
}

function pick(value: number) {
  if (boundsValid.value && value >= minDate.value && value <= maxDate.value) selected.value = cursor.value = value
}

function cancel() {
  visible.value = false
}

const selectedDateTime = computed(() => {
  const [hour, minute] = time.value
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return undefined
  const value = new Date(selected.value)
  value.setHours(hour, minute, 0, 0)
  // A local time skipped by a daylight-saving transition must not silently change.
  return value.getHours() === hour && value.getMinutes() === minute
    ? value.getTime() : undefined
})
const timeError = computed(() => {
  if (!props.showTime) return ''
  if (selectedDateTime.value === undefined) return '该日期没有此时间，请重新选择。'
  return props.disableFuture && selectedDateTime.value > Date.now() ? '时间不能晚于当前时间。' : ''
})
// Editing a service date can involve browsing many years before choosing a day.
const needsDay = computed(() => {
  if (!props.requireVisibleDate || useReel.value) return false
  const chosen = new Date(selected.value)
  return panel.value !== 'day' || year.value !== chosen.getFullYear() || month.value !== chosen.getMonth()
})
const canConfirm = computed(() => !needsDay.value && boundsValid.value && !reelError.value && (!props.showTime || (selectedDateTime.value !== undefined && !timeError.value)))
const selectedLabel = computed(() => {
  const suffix = props.showTime && selectedDateTime.value !== undefined
    ? ` ${String(time.value[0]).padStart(2, '0')}:${String(time.value[1]).padStart(2, '0')}` : ''
  return `${formatDate(selected.value)}${suffix}`
})

function confirm() {
  if (!canConfirm.value) return
  // 未填写的表单也会传入建议时间。直接确认默认值时仍需通知表单。
  emit('update:modelValue', props.showTime ? selectedDateTime.value! : selected.value)
  cancel()
}

async function focusCursor() {
  // #ifdef H5
  await nextTick()
  elementOf(grid.value)?.querySelector<HTMLElement>(`[data-date="${cursor.value}"]`)?.focus()
  // #endif
}

function onDayKey(event: KeyboardEvent) {
  if (event.isComposing || preventActionKey(event)) return
  const day = cursorDate.value
  switch (event.key) {
    case 'ArrowLeft': cursor.value = clampDay(new Date(year.value, month.value, day.getDate() - 1).getTime()); break
    case 'ArrowRight': cursor.value = clampDay(new Date(year.value, month.value, day.getDate() + 1).getTime()); break
    case 'ArrowUp': cursor.value = clampDay(new Date(year.value, month.value, day.getDate() - 7).getTime()); break
    case 'ArrowDown': cursor.value = clampDay(new Date(year.value, month.value, day.getDate() + 7).getTime()); break
    case 'Home': cursor.value = clampDay(new Date(year.value, month.value, day.getDate() - day.getDay()).getTime()); break
    case 'End': cursor.value = clampDay(new Date(year.value, month.value, day.getDate() + 6 - day.getDay()).getTime()); break
    case 'PageUp': changeMonth(event.shiftKey ? -12 : -1); break
    case 'PageDown': changeMonth(event.shiftKey ? 12 : 1); break
    default: return
  }
  event.preventDefault()
  event.stopPropagation()
  void focusCursor()
}
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <MobileBottomSheet picker :initial-snap="showTime ? .9 : undefined" :fit-height="showTime ? undefined : calendarHeight" v-model="visible" :title="title" :close-label="showTime ? '关闭日期时间选择' : '关闭日期选择'"
    root-portal content-insets :z-index="180" :trigger-id="triggerId"
    :dialog-id="triggerId ? `${triggerId}-date-dialog` : undefined"
    initial-focus=".mobile-calendar__day[tabindex='0']">
    <view class="mobile-calendar" :style="nativeCalendarStyle">
      <MobileSegmented v-if="hasReel" v-model="dateMode" label="日期选择方式" :options="dateModes" single-row surface="hybrid" />
      <view v-if="useReel" class="mobile-calendar__reel">
        <MobileGlassDateReel v-if="visible" v-model:date="reelDay" mode="date" :start-year="startYear" :end-year="endYear" />
        <text v-if="reelError" class="mobile-calendar__time-error" role="alert">{{ reelError }}</text>
      </view>
      <template v-else>
      <view class="mobile-calendar__navigation">
        <MobileAction class="mobile-calendar__step" variant="icon" :glass-material="toolMaterial" native-round-icon :aria-label="stepLabel(-1)" :disabled="!canStep(-1)" @click="stepPeriod(-1)">
          <view class="mobile-calendar__glyph mobile-calendar__glyph--previous"><MobileIcon name="chevron" :size="15" tone="accent" /></view>
        </MobileAction>
        <view class="mobile-calendar__period">
          <MobileAction class="mobile-calendar__period-button mobile-calendar__year" variant="link" aria-label="选择年份" :aria-expanded="panel === 'year'" @click="togglePanel('year')">
            <text class="mobile-calendar__period-label">{{ year }}年</text><view class="mobile-calendar__period-chevron"><MobileIcon name="chevron" :size="12" tone="accent" /></view>
          </MobileAction>
          <MobileAction class="mobile-calendar__period-button" variant="link" aria-label="选择月份" :aria-expanded="panel === 'month'" @click="togglePanel('month')">
            <text class="mobile-calendar__period-label">{{ month + 1 }}月</text><view class="mobile-calendar__period-chevron"><MobileIcon name="chevron" :size="12" tone="accent" /></view>
          </MobileAction>
        </view>
        <MobileAction class="mobile-calendar__step" variant="icon" :glass-material="toolMaterial" native-round-icon :aria-label="stepLabel(1)" :disabled="!canStep(1)" @click="stepPeriod(1)">
          <view class="mobile-calendar__glyph"><MobileIcon name="chevron" :size="15" tone="accent" /></view>
        </MobileAction>
      </view>
      <view v-if="panel !== 'day'" ref="chooser" class="mobile-calendar__choices" role="group" :aria-label="panel === 'year' ? '年份列表' : '月份列表'">
        <text class="mobile-calendar__choice-caption" role="status">{{ panel === 'year' ? yearChoices[0] + '–' + yearChoices[11] + ' 年' : year + ' 年' }}</text>
        <MobileAction v-for="option in panel === 'year' ? yearChoices : monthChoices" :key="panel + '-' + option"
          class="mobile-calendar__choice" :class="{ 'mobile-calendar__choice--selected': option === (panel === 'year' ? year : month + 1) }"
          :aria-label="option + (panel === 'year' ? '年' : '月')" :aria-pressed="option === (panel === 'year' ? year : month + 1)"
          :disabled="panel === 'year' ? !canChooseYear(option) : !canShowMonth(year, option - 1)" @click="choosePeriod(option)">
          <text class="mobile-calendar__choice-text" :class="{ 'mobile-calendar__choice-text--selected': option === (panel === 'year' ? year : month + 1) }">{{ option }}{{ panel === 'year' ? '年' : '月' }}</text>
        </MobileAction>
      </view>

      <view v-if="panel === 'day'" class="mobile-calendar__grid" aria-hidden="true">
        <text v-for="weekday in CALENDAR_WEEKDAYS" :key="weekday" class="mobile-calendar__weekday">{{ weekday }}</text>
      </view>
      <view v-if="panel === 'day'" ref="grid" class="mobile-calendar__grid" role="group" :aria-label="period">
        <template v-for="cell in days" :key="cell.key">
          <MobileAction v-if="cell.value !== undefined" class="mobile-action mobile-calendar__day" role="button"
            :class="{ 'mobile-action--disabled': cell.disabled }"
            :tabindex="cell.value === cursor ? 0 : -1" :data-date="cell.value" :aria-label="cell.label"
            :disabled="(cell.disabled) || undefined" :aria-disabled="!!(cell.disabled)"
            :aria-pressed="cell.value === selected" :aria-current="cell.value === today ? 'date' : undefined"
            hover-class="mobile-calendar__day--pressed" @click="pick(cell.value)"
            @keydown="onDayKey"
          >
            <view class="mobile-calendar__number" :class="{ 'mobile-calendar__number--selected': cell.value === selected, 'mobile-calendar__number--round': glass && cell.value === selected, 'mobile-calendar__number--today': cell.value === today }">
              <text class="mobile-calendar__digits" :class="{ 'mobile-calendar__digits--today': cell.value === today, 'mobile-calendar__digits--selected': cell.value === selected, 'mobile-calendar__digits--disabled': cell.disabled }">{{ cell.number }}</text>
            </view>
          </MobileAction>
          <view v-else class="mobile-calendar__blank" aria-hidden="true" />
        </template>
      </view>
      </template>
      <view v-if="showTime && panel === 'day'" class="mobile-calendar__time">
        <text class="mobile-calendar__time-title">时间 · 24 小时制</text>
        <MobileTimeWheel v-if="visible" v-model="time" compact />
        <text v-if="timeError" class="mobile-calendar__time-error" role="alert">{{ timeError }}</text>
      </view>
    </view>
    <template #footer>
      <view class="mobile-calendar__footer">
        <text class="mobile-calendar__selection" role="status">{{ needsDay ? '请选择具体日期' : '已选：' + selectedLabel }}</text>
        <MobileControlRow :field-basis="44" :action-basis="44" :field-grow="1" :action-grow="1" :gap="8" stretch>
          <MobileAction glass-material="clear" class="mobile-action mobile-calendar__action mobile-calendar__action--cancel"
            role="button" tabindex="0" hover-class="mobile-action--pressed"
            @click="cancel"><text class="mobile-calendar__action-label mobile-calendar__action-label--cancel">取消</text></MobileAction>
          <template #action><MobileAction glass-material="tinted" class="mobile-action mobile-calendar__action mobile-calendar__action--confirm"
            role="button" :tabindex="canConfirm ? 0 : -1" :class="{ 'mobile-action--disabled': !canConfirm }" :disabled="(!canConfirm) || undefined" :aria-disabled="!!(!canConfirm)" hover-class="mobile-action--pressed"
            @click="confirm"><text class="mobile-calendar__action-label mobile-calendar__action-label--confirm">确定</text></MobileAction></template>
        </MobileControlRow>
      </view>
    </template>
  </MobileBottomSheet>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <MobileBottomSheet picker :initial-snap="showTime ? .9 : undefined" :fit-height="showTime ? undefined : calendarHeight" v-model="visible" :title="title" :close-label="showTime ? '关闭日期时间选择' : '关闭日期选择'"
    root-portal :z-index="180" :trigger-id="triggerId"
    :dialog-id="triggerId ? `${triggerId}-date-dialog` : undefined"
    initial-focus=".mobile-calendar__day[tabindex='0']">
    <view class="mobile-calendar">
      <MobileSegmented v-if="hasReel" v-model="dateMode" label="日期选择方式" :options="dateModes" single-row surface="hybrid" />
      <view v-if="useReel" class="mobile-calendar__reel">
        <MobileGlassDateReel v-if="visible" v-model:date="reelDay" mode="date" :start-year="startYear" :end-year="endYear" />
        <text v-if="reelError" class="mobile-calendar__time-error" role="alert">{{ reelError }}</text>
      </view>
      <template v-else>
      <view class="mobile-calendar__navigation">
        <MobileAction class="mobile-calendar__step" variant="icon" :glass-material="toolMaterial" :aria-label="stepLabel(-1)" :disabled="!canStep(-1)" @click="stepPeriod(-1)">
          <view class="mobile-calendar__glyph mobile-calendar__glyph--previous"><MobileIcon name="chevron" :size="15" tone="accent" /></view>
        </MobileAction>
        <view class="mobile-calendar__period">
          <MobileAction class="mobile-calendar__period-button" variant="link" aria-label="选择年份" :aria-expanded="panel === 'year'" @click="togglePanel('year')">
            <text class="mobile-calendar__period-label">{{ year }}年</text><MobileIcon name="chevron" :size="12" container-class="mobile-calendar__period-chevron" tone="accent" />
          </MobileAction>
          <MobileAction class="mobile-calendar__period-button" variant="link" aria-label="选择月份" :aria-expanded="panel === 'month'" @click="togglePanel('month')">
            <text class="mobile-calendar__period-label">{{ month + 1 }}月</text><MobileIcon name="chevron" :size="12" container-class="mobile-calendar__period-chevron" tone="accent" />
          </MobileAction>
        </view>
        <MobileAction class="mobile-calendar__step" variant="icon" :glass-material="toolMaterial" :aria-label="stepLabel(1)" :disabled="!canStep(1)" @click="stepPeriod(1)">
          <view class="mobile-calendar__glyph"><MobileIcon name="chevron" :size="15" tone="accent" /></view>
        </MobileAction>
      </view>
      <view v-if="panel !== 'day'" ref="chooser" class="mobile-calendar__choices" role="group" :aria-label="panel === 'year' ? '年份列表' : '月份列表'">
        <text class="mobile-calendar__choice-caption" role="status">{{ panel === 'year' ? yearChoices[0] + '–' + yearChoices[11] + ' 年' : year + ' 年' }}</text>
        <MobileAction v-for="option in panel === 'year' ? yearChoices : monthChoices" :key="panel + '-' + option"
          class="mobile-calendar__choice" :class="{ 'mobile-calendar__choice--selected': option === (panel === 'year' ? year : month + 1) }"
          :aria-label="option + (panel === 'year' ? '年' : '月')" :aria-pressed="option === (panel === 'year' ? year : month + 1)"
          :disabled="panel === 'year' ? !canChooseYear(option) : !canShowMonth(year, option - 1)" @click="choosePeriod(option)">
          <text class="mobile-calendar__choice-text" :class="{ 'mobile-calendar__choice-text--selected': option === (panel === 'year' ? year : month + 1) }">{{ option }}{{ panel === 'year' ? '年' : '月' }}</text>
        </MobileAction>
      </view>

      <view v-if="panel === 'day'" class="mobile-calendar__grid" aria-hidden="true">
        <text v-for="weekday in CALENDAR_WEEKDAYS" :key="weekday" class="mobile-calendar__weekday">{{ weekday }}</text>
      </view>
      <view v-if="panel === 'day'" ref="grid" class="mobile-calendar__grid" role="group" :aria-label="period">
        <template v-for="cell in days" :key="cell.key">
          <button v-if="cell.value !== undefined" class="mobile-action mobile-calendar__day" role="button"
            :class="{ 'mobile-action--disabled': cell.disabled }"
            :tabindex="cell.value === cursor ? 0 : -1" :data-date="cell.value" :aria-label="cell.label"
            :disabled="(cell.disabled) || undefined" :aria-disabled="!!(cell.disabled)"
            :aria-pressed="cell.value === selected" :aria-current="cell.value === today ? 'date' : undefined"
            hover-class="mobile-calendar__day--pressed" @click="pick(cell.value)"
            @keydown="onDayKey" @keyup="activateActionKey($event, () => pick(cell.value))"
          >
            <view class="mobile-calendar__number" :class="{ 'mobile-calendar__number--selected': cell.value === selected, 'mobile-calendar__number--today': cell.value === today }">
              <text class="mobile-calendar__digits" :class="{ 'mobile-calendar__digits--today': cell.value === today, 'mobile-calendar__digits--selected': cell.value === selected, 'mobile-calendar__digits--disabled': cell.disabled }">{{ cell.number }}</text>
            </view>
          </button>
          <view v-else class="mobile-calendar__blank" aria-hidden="true" />
        </template>
      </view>
      </template>
      <view v-if="showTime && panel === 'day'" class="mobile-calendar__time">
        <text class="mobile-calendar__time-title">时间 · 24 小时制</text>
        <MobileTimeWheel v-if="visible" v-model="time" compact />
        <text v-if="timeError" class="mobile-calendar__time-error" role="alert">{{ timeError }}</text>
      </view>
    </view>
    <template #footer>
      <view class="mobile-calendar__footer">
        <text class="mobile-calendar__selection" role="status">{{ needsDay ? '请选择具体日期' : '已选：' + selectedLabel }}</text>
        <view class="mobile-calendar__actions">
          <button class="mobile-action mobile-calendar__action mobile-calendar__action--cancel"
            role="button" tabindex="0" hover-class="mobile-action--pressed"
            @click="cancel" @keydown="preventActionKey" @keyup="activateActionKey($event, cancel)"><text class="mobile-calendar__action-label mobile-calendar__action-label--cancel">取消</text></button>
          <button class="mobile-action mobile-calendar__action mobile-calendar__action--confirm"
            role="button" :tabindex="canConfirm ? 0 : -1" :class="{ 'mobile-action--disabled': !canConfirm }" :disabled="(!canConfirm) || undefined" :aria-disabled="!!(!canConfirm)" hover-class="mobile-action--pressed"
            @click="confirm" @keydown="preventActionKey" @keyup="activateActionKey($event, confirm)"><text class="mobile-calendar__action-label mobile-calendar__action-label--confirm">确定</text></button>
        </view>
      </view>
    </template>
  </MobileBottomSheet>
  <!-- #endif -->
</template>

<style scoped lang="scss">
.mobile-calendar__reel { padding-top: 12px; }
.mobile-calendar {
  --mobile-calendar-accent: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong)));
  // Keep seven 44px touch targets at 320px and align to the header at regular widths.
  --mobile-calendar-inset: clamp(4px, calc((100% - 308px) / 2), 16px);
  padding: 8px max(var(--mobile-calendar-inset), var(--mobile-safe-right, 0px)) 8px
    max(var(--mobile-calendar-inset), var(--mobile-safe-left, 0px));
}

.mobile-calendar__navigation { display: flex; flex-direction: row; align-items: center; margin-bottom: 4px; }
.mobile-calendar__step.mobile-action { flex: 0 0 44px; min-height: 44px; }
.mobile-calendar__glyph { display: flex; flex-direction: row; justify-content: center; align-items: center; }
.mobile-calendar__glyph--previous { transform: rotate(180deg); }
.mobile-calendar__step.mobile-action { color: var(--mobile-calendar-accent); border-radius: 12px; }
.mobile-calendar__period {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  flex: 1;
  flex-direction: row;
  min-width: 0;
  font-size: var(--mobile-type-heading, 1rem);
  font-weight: 700;
  line-height: 1.25;
}
.mobile-calendar__period-label { white-space: nowrap; font-weight:700; font-size:var(--mobile-type-heading,16px); color:var(--mobile-workspace-ink,#182d27); }
.mobile-calendar__period-button.mobile-action {
  display:flex; flex-direction:row; align-items:center; justify-content:center;
  min-height:44px; min-width:44px; padding:0 4px;
}
.mobile-calendar__period-chevron { margin-left:3px; transform:rotate(90deg); }
/* #ifdef H5 */
.mobile-calendar__step[data-glass-host] { border-radius: 50%; }
.mobile-calendar__period { gap: 4px; }
/* #endif */
.mobile-calendar__choices { display:flex; flex-direction:row; flex-wrap:wrap; align-content:flex-start; min-height:230px; padding-bottom:8px; }
.mobile-calendar__choice-caption { width:100%; padding:4px 0 8px; text-align:center; color:var(--mobile-workspace-muted,#566174); font-size:var(--mobile-type-label,13px); }
.mobile-calendar__choice.mobile-action { display:flex; flex-direction:row; align-items:center; justify-content:center; text-align:center; flex:0 0 33.3333%; min-width:0; min-height:48px; border-radius:var(--mobile-control-radius,12px); }
.mobile-calendar__choice-text { color:var(--mobile-workspace-ink,#182d27); font-size:var(--mobile-type-action,15px); font-weight:600; }
.mobile-calendar__choice--selected.mobile-action { background-color:var(--mobile-workspace-accent,#0f6b5b); }
.mobile-calendar__choice-text--selected { color:var(--mobile-workspace-on-accent,#fff); }
.mobile-calendar__choice.mobile-action--disabled { opacity:.45; }

.mobile-calendar__grid { display: flex; flex-direction: row; flex-wrap: wrap; align-items: stretch; }
.mobile-calendar__weekday, .mobile-calendar__blank, .mobile-calendar__day.mobile-action {
  flex: 0 0 14.2857%;
  width: 14.2857%;
  text-align: center;
}
.mobile-calendar__weekday { padding: 5px 0; font-size: var(--mobile-type-label, max(12px, .8125rem)); color: var(--mobile-workspace-muted, #566174); }
.mobile-calendar__day.mobile-action {
  display: flex;
  min-width: 0;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  font-size: var(--mobile-type-action, max(14px, .9375rem));

/* #ifndef APP && VUE3-VAPOR */
font-variant-numeric: tabular-nums;
/* #endif */

  line-height: 1.2;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-calendar__day.mobile-action:focus-visible, .mobile-calendar__step.mobile-action:focus-visible { outline-offset: -2px; }
/* #endif */
.mobile-calendar__number {
  display: flex;
  min-width: 34px;
  min-height: 34px;
  padding: 2px;
  box-sizing: border-box;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  border: 1px solid transparent;
}
.mobile-calendar__number--today { border-color: var(--mobile-calendar-accent); font-weight: 700; }
.mobile-calendar__number--selected { color: var(--mobile-workspace-on-accent, #fff); background: var(--mobile-calendar-accent); font-weight: 700; }
.mobile-calendar__step.mobile-action--disabled,
.mobile-calendar__day.mobile-action--disabled {
  color: var(--mobile-workspace-muted, #566174);
  background: transparent;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-calendar__day--pressed .mobile-calendar__number {
  background: var(--tms-primary-soft, var(--smis-primary-soft));
}
.mobile-calendar__day--pressed .mobile-calendar__number--selected { background: var(--mobile-calendar-accent); }
/* #endif */

.mobile-calendar__time { display: flex; flex-direction: column;
/* #ifndef APP && VUE3-VAPOR */
gap: 8px;
/* #endif */
 padding: 12px 4px 4px; border-top: 1px solid var(--mobile-workspace-line, var(--tms-line-subtle, var(--smis-line-subtle))); }
.mobile-calendar__time-title { color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong))); font-size: var(--mobile-type-label, .875rem); font-weight: 650; }
.mobile-calendar__time-error { color: var(--tms-red-strong, var(--smis-red-strong, #b42318)); font-size: var(--mobile-type-label, .8125rem); line-height: 1.4; }

.mobile-calendar__footer { display: flex; flex-direction: column;
/* #ifndef APP && VUE3-VAPOR */
gap: 8px;
/* #endif */
 }
.mobile-calendar__actions { display: flex; flex-direction: row;
/* #ifndef APP && VUE3-VAPOR */
gap: 8px;
/* #endif */
 }
.mobile-calendar__selection { font-size: var(--mobile-type-label, max(12px, .8125rem)); color: var(--mobile-workspace-muted, #566174); }
.mobile-calendar__action.mobile-action {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: max(44px, var(--mobile-workspace-action-height, 44px));
  align-items: center;
  justify-content: center;
  padding: 6px;
  border-radius: var(--tms-control-radius, var(--smis-control-radius, 12px));
  font-size: var(--mobile-type-action, .9375rem);
  font-weight: 700;
}
.mobile-calendar__action--cancel.mobile-action {
  color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  background: var(--tms-primary-soft, var(--smis-primary-soft));
}
.mobile-calendar__action--confirm.mobile-action {
  color: var(--mobile-workspace-on-accent, #fff);
  background: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
}
.mobile-calendar__digits { font-size: var(--mobile-type-action, .9375rem); color: var(--mobile-workspace-ink, var(--tms-text-strong, #172033)); }
.mobile-calendar__digits--today { font-weight: 700; }
.mobile-calendar__digits--selected { color: var(--mobile-workspace-on-accent, #fff); font-weight: 700; }
.mobile-calendar__digits--disabled { color: var(--mobile-workspace-muted, #566174); }
.mobile-calendar__action-label { font-size: var(--mobile-type-action, .9375rem); font-weight: 700; }
.mobile-calendar__action-label--cancel { color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); }
.mobile-calendar__action-label--confirm { color: var(--mobile-workspace-on-accent, #fff); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-calendar { padding: 8px 4px; }
.mobile-calendar__step.mobile-action { flex-basis: 44px; min-width: 44px; width: 44px; height: 44px; }
.mobile-calendar__year { margin-right: 4px; }
.mobile-calendar__number--round { border-radius: 999px; }
.mobile-calendar__weekday { padding: 5px 0; }
.mobile-calendar__period-label { font-size: var(--mobile-type-heading, 16px); font-weight: 700; }
.mobile-calendar__period-label { color: var(--mobile-workspace-ink, #182d27); }
.mobile-calendar__number--today { border-color: var(--mobile-workspace-accent, #0f6b5b); }
.mobile-calendar__number--selected { background-color: var(--mobile-workspace-accent, #0f6b5b); }
/* Native max() is not a supported minimum; retain the H5 44px outer target. */
.mobile-calendar__action.mobile-action { min-height: 32px; }
.mobile-calendar__action.mobile-action--lens {
  min-height: 48px;
  padding-top: 0;
  padding-bottom: 0;
  border-radius: 24px;
}
.mobile-calendar__action--cancel.mobile-action--frost {
  background-color: var(--mobile-glass-panel-fill, var(--mobile-workspace-surface, #fff));
}
.mobile-calendar__number { font-size: var(--mobile-type-action, 15px); }
.mobile-calendar__digits, .mobile-calendar__action-label { font-size: var(--mobile-type-action, 15px); }
.mobile-calendar__weekday, .mobile-calendar__selection, .mobile-calendar__time-title, .mobile-calendar__time-error { font-size: var(--mobile-type-label, 13px); }
.mobile-calendar__weekday, .mobile-calendar__selection { line-height: 1.45; }
.mobile-calendar__period-label { line-height: 1.25; }
.mobile-calendar__digits { line-height: 1.2; }
.mobile-calendar__day--pressed { opacity: 0.78; }
.mobile-calendar__selection { margin-bottom: 8px; }
.mobile-calendar__time-title { margin-bottom: 8px; }
.mobile-calendar__time-error { margin-top: 8px; }
/* #endif */
/* #ifdef H5 */
/* A short landscape viewport has room beside the grid. Keep the controls
   within reach while the days scroll under a fixed weekday row. */
@media (min-width: 480px) and (max-height: 580px) and (orientation: landscape) {
  .mobile-calendar {
    display: grid;
    grid-template-columns: 112px minmax(0, 1fr);
    column-gap: 12px;
    align-items: start;
  }
  .mobile-calendar__navigation {
    position: sticky;
    top: 6px;
    grid-row: 1 / span 2;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .mobile-calendar__period {
    grid-area: 1 / 1 / 2 / 3;
    flex-direction: column;
    align-items: stretch;
  }
  .mobile-calendar__step.mobile-action { width: 100%; }
  .mobile-calendar__grid[aria-hidden] {
    position: sticky;
    top: 0;
    z-index: 1;
    background-color: var(--mobile-workspace-surface, Canvas);
    border-radius: 10px;
  }
  .mobile-calendar__day.mobile-action { scroll-margin-top: 32px; }
  .mobile-calendar__time { grid-column: 1 / -1; }
  .mobile-calendar__footer { flex-direction: row; align-items: center; }
  .mobile-calendar__selection { max-width: 43%; }
  .mobile-calendar__actions { flex: 1; }
}
/* #endif */
</style>

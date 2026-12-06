<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import MobileBottomSheet from './MobileBottomSheet.vue'
import MobileTimeWheel from './MobileTimeWheel.vue'
import MobileIcon from './MobileIcon.vue'
// #ifdef APP && VUE3-VAPOR
import MobileAction from './MobileAction.vue'
import MobileControlRow from './MobileControlRow.vue'
import { inject } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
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
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { elementOf, type ElementTarget } from '../form-focus'
import { CALENDAR_WEEKDAYS, monthDayNumbers } from '../month-calendar'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = defineProps<{ title: string; triggerId?: string; disableFuture?: boolean; showTime?: boolean }>()
const date = defineModel<number>({ required: true })
const visible = defineModel<boolean>('visible', { required: true })

const steps = [{ delta: -12, label: '上一年' }, { delta: -1, label: '上个月' },
  { delta: 1, label: '下个月' }, { delta: 12, label: '下一年' }] as const
const grid = ref<ElementTarget>()
const selected = ref(0)
const cursor = ref(0)
const today = ref(0)
const minDate = ref(0)
const maxDate = ref(0)
const time = ref([0, 0])

function midnight(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function formatDate(value: number) {
  const day = new Date(value)
  return `${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日`
}

watch(visible, (open) => {
  if (!open) return
  const now = new Date()
  today.value = midnight(now)
  minDate.value = new Date(now.getFullYear() - 5, 0, 1).getTime()
  maxDate.value = props.disableFuture ? today.value : new Date(now.getFullYear() + 1, 11, 31).getTime()
  const initial = new Date(date.value)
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
  return { key: value, value, label: formatDate(value), number, disabled: value > maxDate.value }
}))

function canChangeMonth(delta: number) {
  const monthStart = new Date(year.value, month.value + delta, 1).getTime()
  return monthStart >= minDate.value && monthStart <= maxDate.value
}

function changeMonth(delta: number) {
  if (!canChangeMonth(delta)) return false
  const last = new Date(year.value, month.value + delta + 1, 0).getDate()
  cursor.value = clampDay(new Date(year.value, month.value + delta, Math.min(cursorDate.value.getDate(), last)).getTime())
  return true
}

function pick(value: number) {
  if (value <= maxDate.value) selected.value = cursor.value = value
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
const canConfirm = computed(() => !props.showTime || (selectedDateTime.value !== undefined && !timeError.value))
const selectedLabel = computed(() => {
  const suffix = props.showTime && selectedDateTime.value !== undefined
    ? ` ${String(time.value[0]).padStart(2, '0')}:${String(time.value[1]).padStart(2, '0')}` : ''
  return `${formatDate(selected.value)}${suffix}`
})

function confirm() {
  if (!canConfirm.value) return
  date.value = props.showTime ? selectedDateTime.value! : selected.value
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
  <MobileBottomSheet v-model="visible" :title="title" :close-label="showTime ? '关闭日期时间选择' : '关闭日期选择'"
    root-portal :z-index="180" :trigger-id="triggerId"
    :dialog-id="triggerId ? `${triggerId}-date-dialog` : undefined"
    initial-focus=".mobile-calendar__day[tabindex='0']">
    <view class="mobile-calendar" :style="nativeCalendarStyle">
      <view class="mobile-calendar__navigation">
        <template v-for="step in steps" :key="step.delta">
          <view v-if="step.delta === 1" class="mobile-calendar__period" role="status">
            <text class="mobile-calendar__period-label">{{ year }}年</text><text class="mobile-calendar__period-label">{{ month + 1 }}月</text>
          </view>
          <MobileAction
            class="mobile-action mobile-action--icon mobile-calendar__step" role="button"
            :class="{ 'mobile-action--disabled': !canChangeMonth(step.delta) }" :aria-label="step.label"
            :disabled="(!canChangeMonth(step.delta)) || undefined" :aria-disabled="!!(!canChangeMonth(step.delta))"
            :tabindex="canChangeMonth(step.delta) ? 0 : -1" hover-class="mobile-action--pressed"
            @click="changeMonth(step.delta)"
          >
            <view class="mobile-calendar__glyph" :class="{ 'mobile-calendar__glyph--previous': step.delta < 0 }">
              <MobileIcon name="chevron" :size="13" color="var(--mobile-workspace-accent,#0f6b5b)" />
              <MobileIcon v-if="Math.abs(step.delta) === 12" name="chevron" :size="13" color="var(--mobile-workspace-accent,#0f6b5b)" />
            </view>
          </MobileAction>
        </template>
      </view>

      <view class="mobile-calendar__grid" aria-hidden="true">
        <text v-for="weekday in CALENDAR_WEEKDAYS" :key="weekday" class="mobile-calendar__weekday">{{ weekday }}</text>
      </view>
      <view ref="grid" class="mobile-calendar__grid" role="group" :aria-label="period">
        <template v-for="cell in days" :key="cell.key">
          <MobileAction v-if="cell.value !== undefined" class="mobile-action mobile-calendar__day" role="button"
            :class="{ 'mobile-action--disabled': cell.disabled }"
            :tabindex="cell.value === cursor ? 0 : -1" :data-date="cell.value" :aria-label="cell.label"
            :disabled="(cell.disabled) || undefined" :aria-disabled="!!(cell.disabled)"
            :aria-pressed="cell.value === selected" :aria-current="cell.value === today ? 'date' : undefined"
            hover-class="mobile-calendar__day--pressed" @click="pick(cell.value)"
            @keydown="onDayKey"
          >
            <view class="mobile-calendar__number" :class="{ 'mobile-calendar__number--selected': cell.value === selected, 'mobile-calendar__number--today': cell.value === today }">
              <text class="mobile-calendar__digits" :class="{ 'mobile-calendar__digits--today': cell.value === today, 'mobile-calendar__digits--selected': cell.value === selected, 'mobile-calendar__digits--disabled': cell.disabled }">{{ cell.number }}</text>
            </view>
          </MobileAction>
          <view v-else class="mobile-calendar__blank" aria-hidden="true" />
        </template>
      </view>
      <view v-if="showTime" class="mobile-calendar__time">
        <text class="mobile-calendar__time-title">时间 · 24 小时制</text>
        <MobileTimeWheel v-if="visible" v-model="time" compact />
        <text v-if="timeError" class="mobile-calendar__time-error" role="alert">{{ timeError }}</text>
      </view>
    </view>
    <template #footer>
      <view class="mobile-calendar__footer">
        <text class="mobile-calendar__selection" role="status">已选：{{ selectedLabel }}</text>
        <MobileControlRow :field-basis="44" :action-basis="44" :field-grow="1" :action-grow="1" :gap="8" stretch>
          <MobileAction class="mobile-action mobile-calendar__action mobile-calendar__action--cancel"
            role="button" tabindex="0" hover-class="mobile-action--pressed"
            @click="cancel"><text class="mobile-calendar__action-label mobile-calendar__action-label--cancel">取消</text></MobileAction>
          <template #action><MobileAction class="mobile-action mobile-calendar__action mobile-calendar__action--confirm"
            role="button" :tabindex="canConfirm ? 0 : -1" :class="{ 'mobile-action--disabled': !canConfirm }" :disabled="(!canConfirm) || undefined" :aria-disabled="!!(!canConfirm)" hover-class="mobile-action--pressed"
            @click="confirm"><text class="mobile-calendar__action-label mobile-calendar__action-label--confirm">确定</text></MobileAction></template>
        </MobileControlRow>
      </view>
    </template>
  </MobileBottomSheet>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <MobileBottomSheet v-model="visible" :title="title" :close-label="showTime ? '关闭日期时间选择' : '关闭日期选择'"
    root-portal :z-index="180" :trigger-id="triggerId"
    :dialog-id="triggerId ? `${triggerId}-date-dialog` : undefined"
    initial-focus=".mobile-calendar__day[tabindex='0']">
    <view class="mobile-calendar">
      <view class="mobile-calendar__navigation">
        <template v-for="step in steps" :key="step.delta">
          <view v-if="step.delta === 1" class="mobile-calendar__period" role="status">
            <text class="mobile-calendar__period-label">{{ year }}年</text><text class="mobile-calendar__period-label">{{ month + 1 }}月</text>
          </view>
          <button
            class="mobile-action mobile-action--icon mobile-calendar__step" role="button"
            :class="{ 'mobile-action--disabled': !canChangeMonth(step.delta) }" :aria-label="step.label"
            :disabled="(!canChangeMonth(step.delta)) || undefined" :aria-disabled="!!(!canChangeMonth(step.delta))"
            :tabindex="canChangeMonth(step.delta) ? 0 : -1" hover-class="mobile-action--pressed"
            @click="changeMonth(step.delta)" @keydown="preventActionKey" @keyup="activateActionKey($event, () => changeMonth(step.delta))"
          >
            <view class="mobile-calendar__glyph" :class="{ 'mobile-calendar__glyph--previous': step.delta < 0 }">
              <MobileIcon name="chevron" :size="13" color="var(--mobile-calendar-accent)" />
              <MobileIcon v-if="Math.abs(step.delta) === 12" name="chevron" :size="13" color="var(--mobile-calendar-accent)" />
            </view>
          </button>
        </template>
      </view>

      <view class="mobile-calendar__grid" aria-hidden="true">
        <text v-for="weekday in CALENDAR_WEEKDAYS" :key="weekday" class="mobile-calendar__weekday">{{ weekday }}</text>
      </view>
      <view ref="grid" class="mobile-calendar__grid" role="group" :aria-label="period">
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
      <view v-if="showTime" class="mobile-calendar__time">
        <text class="mobile-calendar__time-title">时间 · 24 小时制</text>
        <MobileTimeWheel v-if="visible" v-model="time" compact />
        <text v-if="timeError" class="mobile-calendar__time-error" role="alert">{{ timeError }}</text>
      </view>
    </view>
    <template #footer>
      <view class="mobile-calendar__footer">
        <text class="mobile-calendar__selection" role="status">已选：{{ selectedLabel }}</text>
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
.mobile-calendar__period-label { white-space: nowrap; }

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
.mobile-calendar__step.mobile-action { flex-basis: 48px; min-width: 48px; }
.mobile-calendar__weekday { padding: 5px 0; }
.mobile-calendar__period-label { font-size: var(--mobile-type-heading, 16px); font-weight: 700; }
.mobile-calendar__period-label { color: var(--mobile-workspace-ink, #182d27); }
.mobile-calendar__number--today { border-color: var(--mobile-workspace-accent, #0f6b5b); }
.mobile-calendar__number--selected { background-color: var(--mobile-workspace-accent, #0f6b5b); }
/* Native max() is not a supported minimum; retain the H5 44px outer target. */
.mobile-calendar__action.mobile-action { min-height: 32px; }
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
</style>

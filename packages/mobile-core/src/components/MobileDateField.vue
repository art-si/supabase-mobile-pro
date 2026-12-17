<script setup lang="ts">
import { computed, inject, nextTick, onScopeDispose, ref, watch } from 'vue'
import { mobileFieldFocusReporter } from '../field-context'
import { nativeFieldOf, useNativeFieldAttributes, type ElementTarget } from '../form-focus'
import { calendarCursor, isIsoCalendarDate, localIsoCalendarDate } from '../iso-calendar-date'
import MobileAction from './MobileAction.vue'
import MobileCalendarDate from './MobileCalendarDate.vue'
import MobileField from './MobileField.vue'
import MobileIcon from './MobileIcon.vue'
// #ifdef APP && VUE3-VAPOR
import { systemInsetsKey, useSystemInsets } from '../system-insets'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
// #endif

defineOptions({ options:{ styleIsolation:'apply-shared' } })
const props = withDefaults(defineProps<{
  field:string; label:string; min?:string; max?:string; minError?:string; maxError?:string
  clearable?:boolean; disabled?:boolean; required?:boolean; noBottomSpace?:boolean
  error?:string; hint?:string; placeholder?:string
}>(), { clearable:true, placeholder:'YYYY-MM-DD' })
const day = defineModel<string>({ default:'' })
const emit = defineEmits<{ keyboard:[height:number]; clear:[]; confirm:[] }>()
const visible = ref(false)
const focused = ref(false)
const reportFocus = inject(mobileFieldFocusReporter, undefined)
const cursor = ref(0)
const inputVersion = ref(0)
const entry = ref<ElementTarget>()
const describedBy = computed(() => [props.error && props.field+'-error',props.hint && props.field+'-hint'].filter(Boolean).join(' ') || undefined)
const control = useNativeFieldAttributes(() => ({
  id:props.field+'-input', name:props.field, 'aria-label':props.label, 'aria-describedby':describedBy.value,
  'aria-required':props.required ? 'true' : undefined, 'aria-invalid':props.error ? 'true' : undefined,
  autocomplete:'off',
}), entry)
const nativeStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return { color:nativeInsets.value['--mobile-workspace-ink'], fontSize:nativeInsets.value['--mobile-type-input'] || '16px' }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return undefined
  // #endif
})
function focus(active:boolean) {
  focused.value = active
  reportFocus?.(active)
  if (!active) emit('keyboard',0)
}
function keyboard(event:{detail?:{height?:number}}) {
  const height = event.detail?.height
  if (typeof height === 'number' && Number.isFinite(height)) emit('keyboard',Math.max(0,height))
}
function open() {
  if (props.disabled || visible.value) return
  const initial = calendarCursor(day.value, props.min, props.max)
  if (initial === undefined) {
    uni.showToast({ title:'可选日期范围无效', icon:'none' })
    return
  }
  emit('keyboard',0)
  cursor.value = initial
  visible.value = true
}
function update(value:string) {
  day.value = value
  // Uni H5 can replay a debounced previous value on focus after a programmatic edit.
  // #ifdef H5
  inputVersion.value++
  // #endif
}
function choose(timestamp:number) {
  if (props.disabled || !Number.isFinite(timestamp)) return
  const value = localIsoCalendarDate(timestamp)
  if (isIsoCalendarDate(props.min) && value < props.min) {
    uni.showToast({ title:props.minError || '不能早于 ' + props.min, icon:'none' })
    return
  }
  if (isIsoCalendarDate(props.max) && value > props.max) {
    uni.showToast({ title:props.maxError || '不能晚于 ' + props.max, icon:'none' })
    return
  }
  update(value)
}
async function clear() {
  if (props.disabled || !props.clearable || !day.value || visible.value) return
  update('')
  emit('clear')
  // #ifdef H5
  await nextTick()
  if (!props.disabled) nativeFieldOf(entry.value)?.focus()
  // #endif
}
watch(() => props.disabled, disabled => {
  if (disabled) {
    visible.value = false
    if (focused.value) focus(false)
  }
})
onScopeDispose(() => { if (focused.value) reportFocus?.(false) })
</script>

<template>
  <MobileField :field="field" :label="label" :hint="hint" :error="error" :required="required" :no-bottom-space="noBottomSpace">
    <view ref="entry" class="mobile-date" :class="{ 'mobile-date--disabled':disabled }">
      <view class="mobile-date__frame" :class="{ 'mobile-date__frame--focus':focused, 'mobile-date__frame--error':!!error }" aria-hidden="true" />
      <input ref="control" :key="inputVersion" :id="field" :name="field" v-model="day" type="text"
        class="mobile-date__input" :style="nativeStyle" :maxlength="10" :disabled="disabled"
        :placeholder="placeholder" placeholder-class="mobile-date__hint" autocomplete="off"
        :aria-label="label" :aria-required="required" :aria-invalid="!!error" :aria-describedby="describedBy"
        @focus="focus(true)" @blur="focus(false)" @keyboardheightchange="keyboard" @confirm="emit('confirm')" />
      <MobileAction v-if="day && clearable && !disabled" :id="field + '-clear'" class="mobile-date__action mobile-date__clear"
        variant="icon" :aria-label="'清除' + label" @click="clear">
        <MobileIcon name="close" size="15px" tone="muted" />
      </MobileAction>
      <MobileAction :id="field + '-open'" class="mobile-date__action mobile-date__calendar" variant="icon"
        :aria-label="'选择' + label" :aria-expanded="visible" :disabled="disabled" @click="open">
        <MobileIcon name="schedule" size="19px" :tone="disabled ? 'muted' : 'accent'" />
      </MobileAction>
    </view>
  </MobileField>
  <MobileCalendarDate :model-value="cursor" v-model:visible="visible" :title="'选择' + label"
    :trigger-id="field + '-open'" :min="min" :max="max" @update:model-value="choose" />
</template>

<style scoped lang="scss">
@use '../styles/form';

.mobile-date {
  position:relative; display:flex; flex-direction:row; align-items:center;
  min-width:0; min-height:var(--tms-control-height,44px);
  padding-left:var(--mobile-space-3,12px);
}
.mobile-date__frame {
  position:absolute; top:0; right:0; bottom:0; left:0;
  /* #ifndef APP */
  @include form.control;
  pointer-events:none;
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  border:1px solid var(--mobile-field-line,#d4d4da);
  border-radius:var(--tms-control-radius,10px);
  background-color:var(--mobile-field-background,#f5f5f7);
  /* #endif */
}
.mobile-date__input {
  position:relative; min-width:0; flex:1;
  height:var(--tms-control-height,44px);
  font-size:var(--mobile-type-input,16px);
  color:var(--tms-text,var(--mobile-workspace-ink));
  /* #ifndef APP */
  font-variant-numeric:tabular-nums;
  scroll-margin-block-end:var(--mobile-field-scroll-clearance,100px);
  /* #endif */
}
.mobile-date__hint,.mobile-date__clear { color:var(--tms-muted,var(--mobile-workspace-muted)); }
.mobile-date__calendar { color:var(--tms-primary,var(--mobile-workspace-accent)); }
.mobile-date__action {
  position:relative; display:flex; align-items:center; justify-content:center;
  min-width:var(--mobile-touch-min,44px); min-height:var(--mobile-touch-min,44px);
  flex-shrink:0; padding:0; margin:0;
}
.mobile-date--disabled { opacity:0.6; }
.mobile-date__frame--focus { border-width:2px; border-color:var(--tms-primary,var(--mobile-workspace-accent)); }
.mobile-date__frame--error { border-color:var(--mobile-field-error,var(--tms-red-strong)); }
/* #ifdef H5 */
.mobile-date__input, .mobile-date__input :deep(.uni-input-input) {
  background-color:transparent;
  color:var(--tms-text,var(--mobile-workspace-ink));
}
.mobile-date__action:focus-visible { outline-offset:-3px; }
/* #endif */
</style>

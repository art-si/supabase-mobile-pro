<script setup lang="ts">
import { ref, watch } from 'vue'
import { showMobileNotice } from '../../../composables/overlays/mobile-notice'
import { calendarCursor, isIsoCalendarDate, localIsoCalendarDate } from '../../../utils/data/calendar/iso-calendar-date'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileCalendarDate from '../MobileCalendarDate/index.vue'
import MobileField from '../../forms/MobileField/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ inheritAttrs:false, options:{ styleIsolation:'apply-shared' } })
const props = withDefaults(defineProps<{
  field:string; label:string; min?:string; max?:string; minError?:string; maxError?:string
  clearable?:boolean; disabled?:boolean; required?:boolean; noBottomSpace?:boolean
  error?:string; hint?:string; placeholder?:string; requireVisibleDate?:boolean
}>(), { clearable:true, placeholder:'YYYY-MM-DD' })
const day = defineModel<string>({ default:'' })
const emit = defineEmits<{ keyboard:[height:number]; clear:[]; confirm:[] }>()
const visible = ref(false)
const cursor = ref(0)
const editVersion = ref(0)

function open() {
  if (props.disabled || visible.value) return
  const initial = calendarCursor(day.value, props.min, props.max)
  if (initial === undefined) {
    showMobileNotice({ title:'可选日期范围无效', icon:'none' })
    return
  }
  emit('keyboard',0)
  cursor.value = initial
  visible.value = true
}
function choose(timestamp:number) {
  if (props.disabled || !Number.isFinite(timestamp)) return
  const value = localIsoCalendarDate(timestamp)
  if (isIsoCalendarDate(props.min) && value < props.min) {
    showMobileNotice({ title:props.minError || '不能早于 ' + props.min, icon:'none' })
    return
  }
  if (isIsoCalendarDate(props.max) && value > props.max) {
    showMobileNotice({ title:props.maxError || '不能晚于 ' + props.max, icon:'none' })
    return
  }
  day.value = value
  // Discard Uni H5's queued edit but keep the calendar opener mounted so
  // both the glass drawer and the fallback can restore keyboard focus.
  // #ifdef H5
  editVersion.value++
  // #endif
}
watch(() => props.disabled, disabled => {
  if (disabled) visible.value = false
})
</script>

<template>
  <!-- The input and calendar are siblings. Only the input participates in form layout. -->
  <MobileField :class="$attrs.class" :edit-version="editVersion" v-model="day" :field="field" :label="label" :hint="hint" :error="error"
    :required="required" :no-bottom-space="noBottomSpace" :disabled="disabled" :clearable="clearable"
    :placeholder="placeholder" :maxlength="10" @clear="emit('clear')" @keyboard="emit('keyboard', $event)" @confirm="emit('confirm')">
    <template #suffix>
      <MobileAction :id="field + '-open'" class="mobile-date__action" variant="icon"
        :aria-label="'选择' + label" :aria-expanded="visible" :disabled="disabled" @click="open">
        <MobileIcon name="schedule" size="16px" tone="muted" />
      </MobileAction>
    </template>
  </MobileField>
  <MobileCalendarDate :model-value="cursor" v-model:visible="visible" :title="'选择' + label"
    :trigger-id="field + '-open'" :min="min" :max="max" :require-visible-date="requireVisibleDate" @update:model-value="choose" />
</template>

<style scoped>
.mobile-date__action {
  display:flex; align-items:center; justify-content:center;
  min-width:var(--mobile-touch-min,44px); min-height:var(--mobile-touch-min,44px);
  flex-shrink:0; padding:0; margin:0;
}
/* #ifdef H5 */
.mobile-date__action:focus-visible { outline-offset:-3px; }
/* #endif */
</style>

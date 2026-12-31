<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import MobileField from "../../forms/MobileField/index.vue";
import MobileAction from "../../actions/MobileAction/index.vue";
import MobileIcon from "../../base/MobileIcon/index.vue";
import MobilePickerTrigger from "../../pickers/MobilePickerTrigger/index.vue";
import MobileCalendarDate from "../MobileCalendarDate/index.vue";
import MobileTimePicker from "../MobileTimePicker/index.vue";
import MobileControlRow from "../../forms/MobileControlRow/index.vue";
defineOptions({ options: { styleIsolation: "apply-shared" } });
const props = withDefaults(defineProps<{
  field: string;
  label: string;
  error?: string;
  disabled?: boolean;
  dateOnly?: boolean;
  disableFuture?: boolean;
  required?: boolean;
  noBottomSpace?: boolean;
  clearable?: boolean;
}>(), { clearable: true });
const day = defineModel<string>("date", { required: true });
const time = defineModel<string>("time", { default: "" });
const visible = ref(false);
const timeVisible = ref(false);
const dateLabel = computed(() => `选择${props.label.replace(/(时间|日期)$/, '')}日期`);
const timeLabel = computed(() => `选择${props.label.replace(/时间$/, '')}时间`);
const canClearDate = computed(() => props.clearable && !props.disabled && Boolean(day.value));
const canClearTime = computed(() => props.clearable && !props.disabled && Boolean(time.value));
function clearPart(part: 'date' | 'time') {
  if (part === 'date' && canClearDate.value) day.value = '';
  else if (part === 'time' && canClearTime.value) time.value = '';
  else return;
  // #ifdef H5
  void nextTick(() => document.getElementById(part === 'date' ? props.field : props.field + '-time')?.focus({ preventScroll:true }));
  // #endif
}
const calendar = computed({
  get: () => new Date(day.value + "T12:00:00").getTime(),
  set: (value: number) => {
    const d = new Date(value);
    day.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  },
});
</script>
<template>
  <MobileField :field="field" :label="label" :error="error" :required="required" :no-bottom-space="noBottomSpace">
    <MobileControlRow class="mobile-date-time" :field-basis="164" :field-grow="1" :action-grow="1" :action-basis="124" :gap="8" :has-action="!dateOnly">
      <view class="mobile-date-time__part">
      <MobilePickerTrigger
        class="mobile-date-time__field"
        :id="field"
        indicator="schedule" :trailing-action="canClearDate"
        :label="dateLabel"
        :value="day"
        :expanded="visible"
        :aria-controls="visible ? `${field}-date-dialog` : undefined"
        placeholder="选择日期"
        :disabled="disabled"
        @click="visible = true"
      />
      <MobileAction v-if="canClearDate" class="mobile-date-time__clear" variant="icon" :aria-label="dateLabel.replace('选择','清除')" @click="clearPart('date')">
        <MobileIcon name="close" size="16px" tone="muted" />
      </MobileAction>
      </view>
      <template #action><view class="mobile-date-time__part"><MobilePickerTrigger
        class="mobile-date-time__field"
        :id="field + '-time'"
        indicator="time" :trailing-action="canClearTime"
        :label="timeLabel"
        :value="time"
        :expanded="timeVisible"
        placeholder="选择时间"
        :disabled="disabled"
        :aria-controls="timeVisible ? `${field}-time-dialog` : undefined"
        @click="timeVisible = true"
      />
      <MobileAction v-if="canClearTime" class="mobile-date-time__clear" variant="icon" :aria-label="timeLabel.replace('选择','清除')" @click="clearPart('time')">
        <MobileIcon name="close" size="16px" tone="muted" />
      </MobileAction>
      </view></template>
    </MobileControlRow>
  </MobileField>
  <MobileCalendarDate
    v-model="calendar"
    v-model:visible="visible"
    :title="dateLabel"
    :trigger-id="field"
    :disable-future="disableFuture"
  />
  <MobileTimePicker
    v-if="!dateOnly"
    v-model="time"
    v-model:visible="timeVisible"
    :title="timeLabel"
    :trigger-id="field + '-time'"
  />
</template>
<style scoped>
.mobile-date-time__part { position:relative; min-width:0; display:flex; flex-direction:column; }
.mobile-date-time__field { min-width:0; }
.mobile-date-time__clear.mobile-action {
  position:absolute; top:0; bottom:0; right:0;
  width:48px; min-width:48px;
  min-height:var(--mobile-touch-min,44px); margin:0; padding:0;
  border-radius:24px;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-date-time picker {
  display: block;
  min-width: 0;
}
/* #endif */
</style>

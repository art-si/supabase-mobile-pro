<script setup lang="ts">
import { computed, ref } from "vue";
import MobileField from "./MobileField.vue";
import MobilePickerTrigger from "./MobilePickerTrigger.vue";
import MobileCalendarDate from "./MobileCalendarDate.vue";
import MobileTimePicker from "./MobileTimePicker.vue";
import MobileControlRow from "./MobileControlRow.vue";
defineOptions({ options: { styleIsolation: "apply-shared" } });
const props = defineProps<{
  field: string;
  label: string;
  error?: string;
  disabled?: boolean;
  dateOnly?: boolean;
  disableFuture?: boolean;
  required?: boolean;
  noBottomSpace?: boolean;
}>();
const day = defineModel<string>("date", { required: true });
const time = defineModel<string>("time", { default: "" });
const visible = ref(false);
const timeVisible = ref(false);
const dateLabel = computed(() => `选择${props.label.replace(/(时间|日期)$/, '')}日期`);
const timeLabel = computed(() => `选择${props.label.replace(/时间$/, '')}时间`);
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
    <MobileControlRow class="mobile-date-time" :field-grow="1" :action-grow="1" :action-basis="128" :gap="8" :has-action="!dateOnly">
      <MobilePickerTrigger
        class="mobile-date-time__field"
        :id="field"
        :label="dateLabel"
        :value="day"
        :expanded="visible"
        :aria-controls="visible ? `${field}-date-dialog` : undefined"
        placeholder="选择日期"
        :disabled="disabled"
        @click="visible = true"
      />
      <template #action><MobilePickerTrigger
        class="mobile-date-time__field"
        :id="field + '-time'"
        :label="timeLabel"
        :value="time"
        :expanded="timeVisible"
        placeholder="选择时间"
        :disabled="disabled"
        :aria-controls="timeVisible ? `${field}-time-dialog` : undefined"
        @click="timeVisible = true"
      /></template>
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
.mobile-date-time__field { min-width: 0; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-date-time picker {
  display: block;
  min-width: 0;
}
/* #endif */
</style>
